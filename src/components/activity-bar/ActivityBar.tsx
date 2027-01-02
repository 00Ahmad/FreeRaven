import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  AppWindow, Bot, BrainCircuit, CircleUserRound, Code2, FolderOpen, FolderTree, Globe, Inbox, KeyRound, LayoutGrid, LibraryBig, ListTodo, Megaphone,
  MessagesSquare, Plug, Puzzle, Rocket, Settings, Sparkles, SquareTerminal, UsersRound, Wand, Workflow, Zap, type LucideIcon,
} from "lucide-react";

import { activityIds, activityLayout, nextActivityIndex, type ActivityId } from "@/lib/activity-bar";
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

const VIEWS: Partial<Record<ActivityId, { view: string; also?: string; action: Action }>> = {
  "team-map": { view: "team-map", action: { type: "showTeamMap" } },
  automations: { view: "routines", action: { type: "showRoutines", view: "list" } },
  skills: { view: "skills", action: { type: "showSkills" } },
  "skill-burgers": { view: "skill-burgers", action: { type: "showSkillBurgers" } },
  work: { view: "work", also: "project-map", action: { type: "showWork" } },
  workflows: { view: "workflows", action: { type: "showWorkflows" } },
  files: { view: "files", action: { type: "showFiles" } },
  "published-apps": { view: "published-apps", action: { type: "showPublishedApps" } },
  "team-files": { view: "team-files", action: { type: "showTeamFiles" } },
  announcements: { view: "announcements", action: { type: "showAnnouncements" } },
};

const ICONS: Record<string, LucideIcon> = {
  bullpen: MessagesSquare, "team-map": UsersRound, library: Plug, cli: SquareTerminal, ai: BrainCircuit, botLibrary: LibraryBig, builder: Bot,
  automations: Zap, skills: Sparkles, "skill-burgers": Wand, apps: LayoutGrid, vscode: Code2, keychain: KeyRound, work: ListTodo, workflows: Workflow, files: FolderOpen,
  "published-apps": Rocket, "team-files": FolderTree, inbox: Inbox, announcements: Megaphone, settings: Settings,
  extensions: Puzzle, account: CircleUserRound,
};

const LABELS = {
  bullpen: "activityBar.bullpen", "team-map": "sidebar.nav.teamMap", library: "activityBar.mcp", cli: "activityBar.cli", ai: "activityBar.ai",
  botLibrary: "builder.shelfTitle", builder: "sidebar.nav.builder", automations: "sidebar.nav.automations", skills: "sidebar.nav.skills",
  "skill-burgers": "skillBurger.list.title", apps: "sidebar.nav.apps", vscode: "sidebar.nav.vscode", keychain: "sidebar.nav.keychain",
  work: "work.title", workflows: "workflows.title", files: "sidebar.nav.files", "published-apps": "sidebar.nav.publishedApps", "team-files": "sidebar.nav.teamFiles",
  inbox: "inbox.panel.title", announcements: "announcements.title", settings: "settings.title", extensions: "activityBar.extensions",
  account: "settings.page.account",
} as const;

const FOCUS_RING = "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus";
const BUTTON = cn(
  "relative flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary transition-[background-color,color,transform] duration-150 ease-out",
  "hover:bg-ink/[0.06] hover:text-ink active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100", FOCUS_RING,
);
const TIP_DELAY = 400;

type Tip = { label: string; shortcut?: string; x: number; y: number };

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
  const { activeView, pluginsOpen, appSettingsOpen, appSettingsSection, webPanelId, team } = useStoreSelector((s) => ({
    activeView: s.activeView, pluginsOpen: s.pluginsOpen, appSettingsOpen: s.appSettingsOpen, appSettingsSection: s.appSettingsSection, webPanelId: s.webPanelId, team: Boolean(s.config?.team),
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
  const modalOpen = useModalOpen();
  const railCovered = useRailCovered();
  const covered = modalOpen || railCovered; // both hooks run every render
  const framed = windowFramed(useDesktopCapabilities().capabilities);
  const { top, bottom } = activityLayout({ advanced, skillBurger, team, files, inbox: inboxSupport !== "no", webPanels });
  const ids = activityIds([...top, bottom]);
  const [focused, setFocused] = useState(0);
  const [tip, setTip] = useState<Tip | null>(null);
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
    if (id === "settings") return appSettingsOpen && appSettingsSection !== "cloudAccount";
    if (id === "account") return appSettingsOpen && appSettingsSection === "cloudAccount";
    if (id === "extensions") return false;
    if (id === "inbox") return inbox.open;
    if (id.startsWith("web-panel:")) return overlay === null && activeView === "web-panel" && webPanelId === id.slice(10);
    return overlay === null && !pluginsOpen && (activeView === VIEWS[id]?.view || activeView === VIEWS[id]?.also);
  };

  const open = (id: ActivityId) => {
    const pane = id === "extensions" ? "library" : PANES[id];
    if (pane) {
      if (overlay === pane) return showToolsOverlay(null);
      if (pane === "keychain") return openKeychain(dispatch);
      showToolsOverlay(pane);
      if (pluginsOpen) dispatch({ type: "togglePlugins", open: false });
      return;
    }
    if (id === "settings") return dispatch({ type: "toggleAppSettings", open: !(appSettingsOpen && appSettingsSection !== "cloudAccount"), section: "overview" });
    if (id === "account") return dispatch({ type: "toggleAppSettings", open: !(appSettingsOpen && appSettingsSection === "cloudAccount"), section: "cloudAccount" });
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
    const next = nextActivityIndex(event.key, index, ids.length);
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
  useEffect(() => { if (covered) hideTip(); }, [covered]);

  const entryButton = (id: ActivityId, index: number) => {
    const label = labelOf(id);
    const Icon = iconOf(id);
    const active = isActive(id);
    const badge = id === "inbox" && inboxEntry ? inboxEntry : null;
    const aria = badge && badge.count > 0 ? badge.label : label;
    return (
      <button key={id} type="button" data-activity={id} data-activity-entry={id} aria-label={aria} aria-current={active ? "page" : undefined}
        tabIndex={index === focused ? 0 : -1}
        onClick={() => { setFocused(index); hideTip(); open(id); }}
        onKeyDown={(event) => move(event, index)}
        onMouseEnter={(event) => showTip(label, event.currentTarget)} onMouseLeave={hideTip}
        onFocus={(event) => { setFocused(index); if (event.currentTarget.matches(":focus-visible")) showTip(label, event.currentTarget, true); }} onBlur={hideTip}
        className={cn(BUTTON, active && "bg-accent/[0.14] text-accent-text hover:bg-accent/[0.18] hover:text-accent-text")}>
        <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
        {id === "automations" && needsYou && <span aria-hidden="true" className="absolute right-[9px] top-[9px] size-2 rounded-full bg-danger ring-2 ring-[var(--bar-ground)]" />}
        {badge && badge.count > 0 && <span aria-hidden="true" data-inbox-count className="absolute right-[3px] top-[3px] flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-[var(--bar-ground)]">{badge.shown}</span>}
        {badge && badge.count === 0 && badge.activity && <span aria-hidden="true" className="absolute right-[9px] top-[9px] size-2 rounded-full bg-accent ring-2 ring-[var(--bar-ground)]" />}
      </button>
    );
  };
  const divider = <span aria-hidden="true" data-activity-divider className="my-1 h-px w-7 shrink-0 bg-ink/10" />;
  let at = 0;

  return (
    <nav ref={bar} aria-label={t("activityBar.label")} data-activity-bar data-look="rail" data-native-view-overlay inert={covered || undefined}
      onKeyDown={(event) => { if (event.key === "Escape") hideTip(); }}
      style={{ "--bar-ground": framed ? "var(--color-frame)" : "var(--color-panel)" } as React.CSSProperties}
      className={cn("relative hidden w-[60px] shrink-0 flex-col items-center py-2 transition-opacity duration-200 motion-reduce:transition-none md:flex",
        covered && "opacity-0", framed ? "bg-frame" : "border-r-[0.5px] border-edge bg-panel")}>
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-clip px-2 [scrollbar-width:none]">
        {top.map((run, runIndex) => (
          <Fragment key={run[0]}>
            {runIndex > 0 && divider}
            {run.map((id) => entryButton(id, at++))}
          </Fragment>
        ))}
      </div>
      {bottom.length > 0 && <div className="flex w-full shrink-0 flex-col items-center gap-1 px-2 pt-1">
        {divider}
        {bottom.map((id) => entryButton(id, at++))}
      </div>}
      {tip && <span role="tooltip" data-activity-tip="" style={{ top: tip.y, left: tip.x }}
        className="pointer-events-none fixed z-[70] flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-medium leading-4 text-app shadow-lg">
        {tip.label}{tip.shortcut && <kbd className="rounded bg-app/20 px-1 font-sans text-[11px] opacity-80">{tip.shortcut}</kbd>}
      </span>}
    </nav>
  );
}
