import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import {
  AppWindow, Blocks, Bot, BrainCircuit, Code2, FolderOpen, FolderTree, Globe, Inbox, KeyRound, LibraryBig, ListTodo, Megaphone, MessagesSquare,
  Plug, Puzzle, Rocket, Settings, Sparkles, SquareTerminal, UsersRound, Wand, Zap, Briefcase, type LucideIcon,
} from "lucide-react";

import {
  activityIds, activityLayout, nextActivityIndex, type ActivityEntry, type ActivityGroupId, type ActivityId, type ActivitySection,
} from "@/lib/activity-bar";
import { cn } from "@/lib/cn";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { openKeychain } from "@/lib/open-keychain";
import { showToolsOverlay, useToolsOverlay, type ToolsOverlay } from "@/lib/tools-overlay";
import { useFeature } from "@/lib/use-feature";
import { useWebPanels } from "@/lib/web-panel-preferences";
import { closeInbox, openInbox, useInboxPanel, useInboxSupport } from "@/state/inbox";
import type { Action } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { useDesktopCapabilities, windowFramed } from "../DesktopCapabilities";
import { useModalOpen } from "../Layer";
import { useInboxEntry } from "../SidebarInboxRow";
import { useAutomationsNeedYou } from "../SidebarFooterNav";

const PANES: Partial<Record<ActivityId, ToolsOverlay>> = {
  library: "library", cli: "cli", ai: "ai", botLibrary: "botLibrary", builder: "builder", vscode: "vscode", keychain: "keychain",
};

const VIEWS: Partial<Record<ActivityId, { view: string; action: Action }>> = {
  "team-map": { view: "team-map", action: { type: "showTeamMap" } },
  automations: { view: "routines", action: { type: "showRoutines", view: "list" } },
  skills: { view: "skills", action: { type: "showSkills" } },
  "skill-burgers": { view: "skill-burgers", action: { type: "showSkillBurgers" } },
  work: { view: "work", action: { type: "showWork" } },
  files: { view: "files", action: { type: "showFiles" } },
  "published-apps": { view: "published-apps", action: { type: "showPublishedApps" } },
  "team-files": { view: "team-files", action: { type: "showTeamFiles" } },
  announcements: { view: "announcements", action: { type: "showAnnouncements" } },
};

const ICONS: Record<string, LucideIcon> = {
  bullpen: MessagesSquare, "team-map": UsersRound, library: Plug, cli: SquareTerminal, ai: BrainCircuit, botLibrary: LibraryBig, builder: Bot,
  automations: Zap, skills: Sparkles, "skill-burgers": Wand, apps: Puzzle, vscode: Code2, keychain: KeyRound, work: ListTodo, files: FolderOpen,
  "published-apps": Rocket, "team-files": FolderTree, inbox: Inbox, announcements: Megaphone, settings: Settings,
  bots: Bot, tools: Blocks, workspace: Briefcase,
};

/** The tile behind a row's icon in a flyout: the same colours the Tools popup gives each tool. */
const TILES: Record<string, string> = {
  library: "teal", cli: "silver", ai: "purple", botLibrary: "green", builder: "cyan", skills: "purple", "skill-burgers": "coral", apps: "blue",
  vscode: "chrome", keychain: "yellow", work: "orange", files: "blue", "published-apps": "red", "team-files": "silver", announcements: "pink",
};

const LABELS = {
  bullpen: "activityBar.bullpen", "team-map": "sidebar.nav.teamMap", library: "activityBar.mcp", cli: "activityBar.cli", ai: "activityBar.ai",
  botLibrary: "builder.shelfTitle", builder: "sidebar.nav.builder", automations: "sidebar.nav.automations", skills: "sidebar.nav.skills",
  "skill-burgers": "skillBurger.list.title", apps: "sidebar.nav.apps", vscode: "sidebar.nav.vscode", keychain: "sidebar.nav.keychain",
  work: "work.title", files: "sidebar.nav.files", "published-apps": "sidebar.nav.publishedApps", "team-files": "sidebar.nav.teamFiles",
  inbox: "inbox.panel.title", announcements: "announcements.title", settings: "settings.title",
} as const;

const GROUP_LABELS = { bots: "activityBar.group.bots", tools: "activityBar.group.tools", workspace: "activityBar.group.workspace" } as const;

const FOCUS_RING = "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus";
const BUTTON = cn(
  "relative flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-[background-color,color,transform] duration-150 ease-out",
  "hover:bg-ink/[0.06] hover:text-ink active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100", FOCUS_RING,
);
const TIP_DELAY = 400;

type Tip = { label: string; shortcut?: string; x: number; y: number };

/** The office's second rail: five places, a flyout for each group of tools, and Inbox and Settings at the foot. */
/** The rail's own sheet (add a place) covers the window from another view; the app's shell marks the root while it does. */
function useRailCovered(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const watcher = new MutationObserver(notify);
      watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-rail-covered"] });
      return () => watcher.disconnect();
    },
    () => document.documentElement.dataset.railCovered === "true",
    () => false,
  );
}

export function ActivityBar() {
  const { activeView, pluginsOpen, appSettingsOpen, webPanelId, team } = useStoreSelector((s) => ({
    activeView: s.activeView, pluginsOpen: s.pluginsOpen, appSettingsOpen: s.appSettingsOpen, webPanelId: s.webPanelId, team: Boolean(s.config?.team),
  }), sameFields);
  const dispatch = useStoreDispatch();
  const advanced = useAdvancedMode();
  const skillBurger = useFeature("skillBurger");
  const webPanels = useWebPanels();
  const files = useCloudFilesReady();
  const overlay = useToolsOverlay();
  const inboxSupport = useInboxSupport();
  const inbox = useInboxPanel();
  const inboxEntry = useInboxEntry();
  const needsYou = useAutomationsNeedYou();
  const covered = useModalOpen() || useRailCovered();
  const framed = windowFramed(useDesktopCapabilities().capabilities);
  const { top, bottom } = activityLayout({ advanced, skillBurger, team, files, inbox: inboxSupport !== "no", webPanels });
  const entries = [...top, ...bottom];
  const [focused, setFocused] = useState(0);
  const [tip, setTip] = useState<Tip | null>(null);
  const [flyout, setFlyout] = useState<{ id: ActivityGroupId; top: number } | null>(null);
  const bar = useRef<HTMLElement>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const panelOf = (id: ActivityId) => (id.startsWith("web-panel:") ? webPanels.find((each) => each.id === id.slice(10)) : undefined);
  const labelOf = (id: ActivityId): string => panelOf(id)?.name ?? t(LABELS[id as keyof typeof LABELS]);
  const iconOf = (id: ActivityId): LucideIcon => {
    const panel = panelOf(id);
    return panel ? (panel.page ? AppWindow : Globe) : ICONS[id] ?? Puzzle;
  };
  const isActive = (id: ActivityId): boolean => {
    const pane = PANES[id];
    if (pane) return overlay === pane;
    if (id === "bullpen") return overlay === null && !pluginsOpen && activeView === "chat";
    if (id === "apps") return overlay === null && pluginsOpen;
    if (id === "settings") return appSettingsOpen;
    if (id === "inbox") return inbox.open;
    if (id.startsWith("web-panel:")) return overlay === null && activeView === "web-panel" && webPanelId === id.slice(10);
    return overlay === null && !pluginsOpen && activeView === VIEWS[id]?.view;
  };
  const entryActive = (entry: ActivityEntry) => (entry.kind === "item" ? isActive(entry.id) : activityIds([entry]).some(isActive));

  const open = (id: ActivityId) => {
    setFlyout(null);
    const pane = PANES[id];
    if (pane) {
      if (overlay === pane) return showToolsOverlay(null);
      if (pane === "keychain") return openKeychain(dispatch);
      showToolsOverlay(pane);
      if (pluginsOpen) dispatch({ type: "togglePlugins", open: false });
      return;
    }
    if (id === "settings") return dispatch({ type: "toggleAppSettings", open: !appSettingsOpen, section: "overview" });
    if (id === "inbox") return inbox.open ? closeInbox() : openInbox();
    if (id === "apps") { showToolsOverlay(null); return dispatch({ type: "togglePlugins", open: !pluginsOpen }); }
    showToolsOverlay(null);
    if (pluginsOpen) dispatch({ type: "togglePlugins", open: false });
    if (id === "bullpen") return dispatch({ type: "showChat" });
    if (id.startsWith("web-panel:")) return dispatch({ type: "showWebPanel", id: id.slice(10) });
    const view = VIEWS[id];
    if (view) dispatch(view.action);
  };

  const buttons = () => [...(bar.current?.querySelectorAll<HTMLButtonElement>("button[data-activity-entry]") ?? [])];
  const move = (event: ReactKeyboardEvent<HTMLElement>, index: number) => {
    const next = nextActivityIndex(event.key, index, entries.length);
    if (next === null) return;
    event.preventDefault();
    setFocused(next);
    buttons()[next]?.focus();
  };
  const hideTip = () => { clearTimeout(tipTimer.current); setTip(null); };
  const showTip = (label: string, element: HTMLElement, now = false) => {
    clearTimeout(tipTimer.current);
    const place = () => {
      const box = element.getBoundingClientRect();
      setTip({ label, x: (bar.current?.getBoundingClientRect().right ?? box.right) + 8, y: box.top + box.height / 2 });
    };
    if (now) place(); else tipTimer.current = setTimeout(place, TIP_DELAY);
  };
  useEffect(() => () => clearTimeout(tipTimer.current), []);
  useEffect(() => { if (covered) { hideTip(); setFlyout(null); } }, [covered]);

  const closeFlyout = (restore: boolean) => {
    const id = flyout?.id;
    setFlyout(null);
    if (restore && id) bar.current?.querySelector<HTMLElement>(`button[data-activity-group="${id}"]`)?.focus();
  };

  const entryButton = (entry: ActivityEntry, index: number): ReactNode => {
    const id = entry.id;
    const group = entry.kind === "group";
    const label = group ? t(GROUP_LABELS[entry.id as ActivityGroupId]) : labelOf(entry.id as ActivityId);
    const Icon = group ? ICONS[id]! : iconOf(entry.id as ActivityId);
    const active = entryActive(entry);
    const expanded = group && flyout?.id === id;
    const badge = id === "inbox" && inboxEntry ? inboxEntry : null;
    const aria = badge && badge.count > 0 ? badge.label : label;
    return (
      <button key={id} type="button" data-activity={group ? undefined : id} data-activity-group={group ? id : undefined} data-activity-entry={id}
        aria-label={aria} aria-current={active && !group ? "page" : undefined}
        aria-haspopup={group ? "menu" : undefined} aria-expanded={group ? expanded : undefined}
        tabIndex={index === focused ? 0 : -1}
        onClick={(event) => {
          setFocused(index); hideTip();
          if (!group) return open(entry.id as ActivityId);
          const box = event.currentTarget.getBoundingClientRect();
          setFlyout(expanded ? null : { id: entry.id as ActivityGroupId, top: box.top });
        }}
        onKeyDown={(event) => {
          move(event, index);
          if (group && !event.defaultPrevented && (event.key === "ArrowRight" || event.key === "Enter" || event.key === " ")) {
            event.preventDefault(); event.currentTarget.click();
          }
        }}
        onMouseEnter={(event) => { if (!expanded) showTip(label, event.currentTarget); }} onMouseLeave={hideTip}
        onFocus={(event) => { setFocused(index); if (event.currentTarget.matches(":focus-visible") && !expanded) showTip(label, event.currentTarget, true); }} onBlur={hideTip}
        className={cn(BUTTON, (active || expanded) && "bg-accent/[0.14] text-accent-text hover:bg-accent/[0.18] hover:text-accent-text")}>
        <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
        {id === "automations" && needsYou && <span aria-hidden="true" className="absolute right-[9px] top-[9px] size-2 rounded-full bg-danger ring-2 ring-[var(--bar-ground)]" />}
        {badge && badge.count > 0 && <span aria-hidden="true" data-inbox-count className="absolute right-[3px] top-[3px] flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-[var(--bar-ground)]">{badge.shown}</span>}
        {badge && badge.count === 0 && badge.activity && <span aria-hidden="true" className="absolute right-[9px] top-[9px] size-2 rounded-full bg-accent ring-2 ring-[var(--bar-ground)]" />}
      </button>
    );
  };

  const openGroup = [...top, ...bottom].find((entry): entry is Extract<ActivityEntry, { kind: "group" }> => entry.kind === "group" && entry.id === flyout?.id);

  return (
    <nav ref={bar} aria-label={t("activityBar.label")} data-activity-bar data-look="rail" data-native-view-overlay inert={covered || undefined}
      onKeyDown={(event) => { if (event.key === "Escape") hideTip(); }}
      style={{ "--bar-ground": framed ? "var(--color-frame)" : "var(--color-panel)" } as React.CSSProperties}
      className={cn("relative hidden w-[60px] shrink-0 flex-col items-center py-2 transition-opacity duration-200 motion-reduce:transition-none md:flex",
        covered && "opacity-0", framed ? "bg-frame" : "border-r-[0.5px] border-edge bg-panel")}>
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-clip px-2 [scrollbar-width:none]">
        {top.map((entry, index) => entryButton(entry, index))}
      </div>
      <div className="flex w-full shrink-0 flex-col items-center gap-1 px-2 pt-2">
        <span aria-hidden="true" className="mb-1 h-px w-7 bg-ink/10" />
        {bottom.map((entry, index) => entryButton(entry, top.length + index))}
      </div>
      {tip && <span role="tooltip" data-activity-tip="" style={{ top: tip.y, left: tip.x }}
        className="pointer-events-none fixed z-[70] flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-medium leading-4 text-app shadow-lg">
        {tip.label}{tip.shortcut && <kbd className="rounded bg-app/20 px-1 font-sans text-[11px] opacity-80">{tip.shortcut}</kbd>}
      </span>}
      {flyout && openGroup && (
        <Flyout group={openGroup} top={flyout.top} anchor={bar} title={t(GROUP_LABELS[openGroup.id])}
          labelOf={labelOf} iconOf={iconOf} isActive={isActive} onPick={open} onClose={closeFlyout} />
      )}
    </nav>
  );
}

/** A group's flyout, beside its button: labelled sections of rows, each a coloured tile and a name. Arrows move, Escape closes. */
function Flyout({ group, top, anchor, title, labelOf, iconOf, isActive, onPick, onClose }: {
  group: Extract<ActivityEntry, { kind: "group" }>;
  top: number;
  anchor: React.RefObject<HTMLElement | null>;
  title: string;
  labelOf: (id: ActivityId) => string;
  iconOf: (id: ActivityId) => LucideIcon;
  isActive: (id: ActivityId) => boolean;
  onPick: (id: ActivityId) => void;
  onClose: (restoreFocus: boolean) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [y, setY] = useState(top);
  useLayoutEffect(() => {
    const height = panel.current?.offsetHeight ?? 0;
    setY(Math.max(8, Math.min(top, window.innerHeight - height - 8)));
  }, [top, group]);
  useEffect(() => {
    const rows = () => [...(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    (rows().find((row) => row.dataset.current === "true") ?? rows()[0])?.focus();
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target)) return;
      if (target instanceof Element && target.closest(`button[data-activity-group="${group.id}"]`)) return;
      onClose(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [group.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    const rows = [...(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape" || event.key === "ArrowLeft") { event.preventDefault(); event.stopPropagation(); return onClose(true); }
    if (event.key === "Tab") return onClose(false);
    const next = nextActivityIndex(event.key, at, rows.length);
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };
  const left = (anchor.current?.getBoundingClientRect().right ?? 60) + 8;
  const sections: ActivitySection[] = group.sections;
  return (
    <div ref={panel} role="menu" aria-label={title} data-activity-flyout={group.id} onKeyDown={onKey} style={{ top: y, left }}
      className="animate-menu-in fixed z-[65] max-h-[calc(100vh-16px)] w-[264px] overflow-y-auto rounded-2xl border border-ink/10 bg-panel/90 p-2 text-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.35),0_2px_8px_rgb(0_0_0/0.12)] backdrop-blur-xl backdrop-saturate-150">
      <h2 className="px-2.5 pb-1 pt-1.5 text-[13px] font-semibold leading-5 tracking-[-0.005em] text-ink">{title}</h2>
      {sections.map((section, index) => (
        <div key={section.label ?? index} role="group" aria-label={section.label ? t(section.label) : title} className={cn(index > 0 || section.label ? "mt-1 border-t-[0.5px] border-ink/10 pt-1" : "")}>
          {section.label && <p className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-medium uppercase leading-4 tracking-[0.04em] text-ink-tertiary">{t(section.label)}</p>}
          {section.ids.map((id) => {
            const Icon = iconOf(id), active = isActive(id), tile = TILES[id] ?? "chrome";
            return (
              <button key={id} type="button" role="menuitem" data-flyout-item={id} data-current={active} aria-current={active ? "page" : undefined} tabIndex={-1}
                onClick={() => onPick(id)}
                className={cn("flex h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-[14px] font-medium transition-colors duration-150 hover:bg-ink/[0.07] motion-reduce:transition-none", FOCUS_RING,
                  "focus-visible:outline-offset-[-2px]", active && "bg-accent/[0.14] text-accent-text")}>
                <span aria-hidden="true" style={{ background: `var(--tile-${tile})` }} className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[var(--tile-ink,#fff)] shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.18)]">
                  <Icon size={16} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1 truncate">{labelOf(id)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
