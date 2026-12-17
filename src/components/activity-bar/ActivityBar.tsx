import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import {
  AppWindow, Bot, BrainCircuit, Code2, FolderOpen, FolderTree, Globe, Inbox, KeyRound, LibraryBig, ListTodo, Megaphone, MessagesSquare,
  Plug, Puzzle, Rocket, Settings, Sparkles, SquareTerminal, UsersRound, Wand, Zap, type LucideIcon,
} from "lucide-react";

import { activityLayout, nextActivityIndex, type ActivityId } from "@/lib/activity-bar";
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
};

const LABELS = {
  bullpen: "activityBar.bullpen", "team-map": "sidebar.nav.teamMap", library: "activityBar.mcp", cli: "activityBar.cli", ai: "activityBar.ai",
  botLibrary: "builder.shelfTitle", builder: "sidebar.nav.builder", automations: "sidebar.nav.automations", skills: "sidebar.nav.skills",
  "skill-burgers": "skillBurger.list.title", apps: "sidebar.nav.apps", vscode: "sidebar.nav.vscode", keychain: "sidebar.nav.keychain",
  work: "work.title", files: "sidebar.nav.files", "published-apps": "sidebar.nav.publishedApps", "team-files": "sidebar.nav.teamFiles",
  inbox: "inbox.panel.title", announcements: "announcements.title", settings: "settings.title",
} as const;

const BUTTON = "relative flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-secondary outline-none transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus";

/** The office's second rail, in the manner of VS Code's Activity Bar: one icon for each place the main view can show. */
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
  const needsYou = useAutomationsNeedYou();
  const framed = windowFramed(useDesktopCapabilities().capabilities);
  const { top, bottom } = activityLayout({ advanced, skillBurger, team, files, inbox: inboxSupport !== "no", webPanels });
  const all = [...top, ...bottom];
  const [focused, setFocused] = useState(0);
  const [tip, setTip] = useState<{ label: string; x: number; y: number } | null>(null);
  const bar = useRef<HTMLElement>(null);

  const panelOf = (id: ActivityId) => (id.startsWith("web-panel:") ? webPanels.find((each) => each.id === id.slice(10)) : undefined);
  const labelOf = (id: ActivityId): string => panelOf(id)?.name ?? t(LABELS[id as keyof typeof LABELS]);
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

  const open = (id: ActivityId) => {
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

  const move = (event: ReactKeyboardEvent<HTMLElement>, index: number) => {
    const next = nextActivityIndex(event.key, index, all.length);
    if (next === null) return;
    event.preventDefault();
    setFocused(next);
    bar.current?.querySelectorAll<HTMLButtonElement>("button[data-activity]")[next]?.focus();
  };
  const showTip = (label: string, element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    setTip({ label, x: (bar.current?.getBoundingClientRect().right ?? box.right) + 6, y: box.top + box.height / 2 });
  };

  const item = (id: ActivityId, index: number): ReactNode => {
    const panel = panelOf(id);
    const Icon = panel ? (panel.page ? AppWindow : Globe) : ICONS[id] ?? Puzzle;
    const active = isActive(id), label = labelOf(id);
    return (
      <button key={id} type="button" data-activity={id} aria-label={label} aria-current={active ? "page" : undefined}
        tabIndex={index === focused ? 0 : -1}
        onClick={() => { setFocused(index); open(id); }} onKeyDown={(event) => move(event, index)}
        onMouseEnter={(event) => showTip(label, event.currentTarget)} onMouseLeave={() => setTip(null)}
        onFocus={(event) => { setFocused(index); if (event.currentTarget.matches(":focus-visible")) showTip(label, event.currentTarget); }} onBlur={() => setTip(null)}
        className={cn(BUTTON, active && "bg-ink/[0.06] text-ink")}>
        {active && <span aria-hidden="true" data-activity-indicator="" className="absolute -left-[5px] top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent" />}
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        {id === "automations" && needsYou && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-danger" />}
      </button>
    );
  };

  return (
    <nav ref={bar} aria-label={t("activityBar.label")} data-activity-bar data-look="rail" data-native-view-overlay
      onKeyDown={(event) => { if (event.key === "Escape") setTip(null); }}
      className={cn("relative hidden w-[46px] shrink-0 flex-col items-center py-2 md:flex", framed ? "bg-frame" : "border-r-[0.5px] border-edge bg-panel")}>
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-clip px-[5px] [scrollbar-width:none]">
        {top.map((id, index) => item(id, index))}
      </div>
      <div className="flex w-full shrink-0 flex-col items-center gap-1 px-[5px] pt-1">
        {bottom.map((id, index) => item(id, top.length + index))}
      </div>
      {tip && <span role="tooltip" data-activity-tip="" style={{ top: tip.y, left: tip.x }}
        className="pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] leading-4 text-app shadow-md">{tip.label}</span>}
    </nav>
  );
}
