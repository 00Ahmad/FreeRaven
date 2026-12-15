import { AppWindow, Bot, Code2, FolderOpen, Hamburger, KeyRound, Library, LibraryBig, FolderTree, Globe, Puzzle, Rocket, Sparkles, UsersRound, Zap } from "lucide-react";
import { useMemo, type ReactNode } from "react";

import { useAppTriggers } from "@/lib/app-triggers";
import { automationsFrom, hasUnseenProblemRun } from "@/lib/automations";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useFeature } from "@/lib/use-feature";
import { showToolsOverlay, useToolsOverlay } from "@/lib/tools-overlay";
import { openKeychain } from "@/lib/open-keychain";
import { useWebPanels } from "@/lib/web-panel-preferences";
import type { SidebarDensity } from "@/lib/sidebar-preferences";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { NavRow, navIconTone } from "./SidebarNavRow";
import { UpdateIndicator } from "./UpdateIndicator";

/** An unseen failed run of an automation the Automations page lists (the same list, so opening it clears the dot), or an app trigger in trouble. */
export function useAutomationsNeedYou(): boolean {
  const { routines, webhooks, routineRuns, bots } = useStoreSelector((state) => ({ routines: state.routines, webhooks: state.webhooks, routineRuns: state.routineRuns, bots: state.bots }), sameFields);
  const appTriggers = useAppTriggers();
  const routinesOnly = typeof window !== "undefined" && window.ogb?.remoteClient?.active === true;
  const unseenProblem = useMemo(() => hasUnseenProblemRun(automationsFrom({
    routines, webhooks: routinesOnly ? [] : webhooks, appTriggers: appTriggers.triggers, runs: routineRuns, bots,
  })), [routines, webhooks, appTriggers.triggers, routineRuns, bots, routinesOnly]);
  return unseenProblem || appTriggers.triggers.some((trigger) => trigger.enabled && trigger.problem);
}

export function SidebarBottomButtons() {
  return (
    <div data-sidebar-bottom-buttons="" className="flex shrink-0 items-center gap-0.5">
      <UpdateIndicator />
    </div>
  );
}

export function SidebarFooterNav({ density, rail = false }: { density: SidebarDensity; rail?: boolean }) {
  const { activeView, pluginsOpen, hasTeam, webPanelId } = useStoreSelector((state) => ({ activeView: state.activeView, pluginsOpen: state.pluginsOpen, hasTeam: Boolean(state.config?.team), webPanelId: state.webPanelId }), sameFields);
  const dispatch = useStoreDispatch();
  const advanced = useAdvancedMode();
  const webPanels = useWebPanels();
  const skillBurger = useFeature("skillBurger");
  const iconsOnly = density === "icons";
  // 16 in the rail's 36px buttons; the avatars-only column's 46px buttons keep 20.
  const iconSize = rail ? 16 : 20;
  const tone = navIconTone;
  const automationsNeedYou = useAutomationsNeedYou();
  const filesReady = useCloudFilesReady();
  const overlay = useToolsOverlay();
  if (!iconsOnly) return null;
  const toolRow = (id: "library" | "vscode" | "keychain" | "builder" | "botLibrary", icon: ReactNode) => <NavRow
    id={id}
    label={id === "botLibrary" ? t("builder.shelfTitle") : t(`sidebar.nav.${id}`)}
    iconsOnly
    rail={rail}
    active={overlay === id}
    icon={() => icon}
    onClick={() => id === "keychain" && overlay !== id ? openKeychain(dispatch) : showToolsOverlay(overlay === id ? null : id)}
  />;
  const toolRows = <>
    {toolRow("library", <Library size={iconSize} className={tone(overlay === "library")} />)}
    {toolRow("builder", <Bot size={iconSize} className={tone(overlay === "builder")} />)}
    {toolRow("botLibrary", <LibraryBig size={iconSize} className={tone(overlay === "botLibrary")} />)}
    {toolRow("vscode", <Code2 size={iconSize} className={tone(overlay === "vscode")} />)}
    {toolRow("keychain", <KeyRound size={iconSize} className={tone(overlay === "keychain")} />)}
  </>;
  const appsRow = <NavRow
    id="apps"
    label={t("sidebar.nav.apps")}
    tourId="nav-apps"
    iconsOnly
    rail={rail}
    active={pluginsOpen}
    icon={(active) => <Puzzle size={iconSize} className={tone(active)} />}
    onClick={() => dispatch({ type: "togglePlugins", open: true })}
  />;
  if (rail) return <nav data-tour="tools" aria-label={t("sidebar.tools")} className="flex flex-col items-center gap-0.5">{appsRow}{toolRows}</nav>;

  return (
    <nav data-tour="tools" aria-label={t("sidebar.tools")} className="flex flex-col items-center gap-1">
      <NavRow
        id="automations"
        label={t("sidebar.nav.automations")}
        tourId="nav-automations"
        iconsOnly
        active={activeView === "routines"}
        attention={automationsNeedYou}
        icon={(active) => <Zap size={iconSize} className={tone(active)} />}
        onClick={() => dispatch({ type: "showRoutines", view: "list" })}
      />
      <NavRow
        id="skills"
        label={t("sidebar.nav.skills")}
        iconsOnly
        active={activeView === "skills"}
        icon={(active) => <Sparkles size={iconSize} className={tone(active)} />}
        onClick={() => dispatch({ type: "showSkills" })}
      />
      {advanced && skillBurger && (
        <NavRow
          id="skill-burgers"
          label={t("skillBurger.list.title")}
          iconsOnly
          active={activeView === "skill-burgers"}
          icon={(active) => <Hamburger size={iconSize} className={tone(active)} />}
          onClick={() => dispatch({ type: "showSkillBurgers" })}
        />
      )}
      {appsRow}
      {toolRows}
      <NavRow
        id="team-map"
        label={t("sidebar.nav.teamMap")}
        tourId="team-tools"
        iconsOnly
        active={activeView === "team-map"}
        icon={(active) => <UsersRound size={iconSize} className={tone(active)} />}
        onClick={() => dispatch({ type: "showTeamMap" })}
      />
      {filesReady && (
        <NavRow
          id="files"
          label={t("sidebar.nav.files")}
          iconsOnly
          active={activeView === "files"}
          icon={(active) => <FolderOpen size={iconSize} className={tone(active)} />}
          onClick={() => dispatch({ type: "showFiles" })}
        />
      )}
      <NavRow
        id="published-apps"
        label={t("sidebar.nav.publishedApps")}
        iconsOnly
        active={activeView === "published-apps"}
        icon={(active) => <Rocket size={iconSize} className={tone(active)} />}
        onClick={() => dispatch({ type: "showPublishedApps" })}
      />
      {hasTeam && (
        <NavRow
          id="team-files"
          label={t("sidebar.nav.teamFiles")}
          iconsOnly
          active={activeView === "team-files"}
          icon={(active) => <FolderTree size={iconSize} className={tone(active)} />}
          onClick={() => dispatch({ type: "showTeamFiles" })}
        />
      )}
      {advanced && webPanels.map((panel) => (
        <NavRow
          key={panel.id}
          id={`web-panel-${panel.id}`}
          label={panel.name}
          iconsOnly
          active={activeView === "web-panel" && webPanelId === panel.id}
          icon={(active) => (panel.page ? <AppWindow size={iconSize} className={tone(active)} /> : <Globe size={iconSize} className={tone(active)} />)}
          onClick={() => dispatch({ type: "showWebPanel", id: panel.id })}
        />
      ))}
    </nav>
  );
}
