import { Archive, Bot, Code2, FolderOpen, FolderTree, Wand, Inbox, Info, Keyboard, KeyRound, Library, LibraryBig, ListTodo, LogOut, Megaphone, MessageSquarePlus, Puzzle, Rocket, Settings, Sparkles, UsersRound, Workflow, Zap, type LucideIcon } from "lucide-react";
import { useMemo } from "react";

import { productName } from "@/lib/brand";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import type { PalettePage, PalettePageId } from "@/lib/palette-pages";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { openKeychain } from "@/lib/open-keychain";
import { useFeature } from "@/lib/use-feature";
import { useAdvancedMode } from "@/lib/interface-mode";
import { requestSidebarPanel } from "@/lib/sidebar-panel-request";
import { openInbox, useInboxSupport } from "@/state/inbox";
import type { Action } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { openPaletteDialog } from "./palette-dialogs";
import { signOutActiveAccount } from "./sign-out/sign-out-account";
import { useSignOutChoice } from "./sign-out/use-sign-out-choice";

export const PAGE_ICONS: Record<PalettePageId, LucideIcon> = {
  inbox: Inbox, automations: Zap, apps: Puzzle, files: FolderOpen, skills: Sparkles, "skill-burgers": Wand,
  library: Library, builder: Bot, botLibrary: LibraryBig, vscode: Code2, keychain: KeyRound, "team-map": UsersRound, work: ListTodo, "project-map": Workflow, "published-apps": Rocket,
  "team-files": FolderTree, announcements: Megaphone, settings: Settings,
  "new-chat": MessageSquarePlus, archived: Archive, shortcuts: Keyboard, about: Info, "sign-out": LogOut,
};

/** Every page and app-wide dialog ⌘K can open here, by the name its sidebar row or menu row has. */
export function usePalettePages(): PalettePage[] {
  const inbox = useInboxSupport() !== "no";
  const files = useCloudFilesReady();
  const skillBurgers = useFeature("skillBurger");
  const team = useStoreSelector((state) => Boolean(state.config?.team));
  const advanced = useAdvancedMode();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const archived = useStoreSelector((state) => state.bots.some((bot) => bot.hidden && !bot.movedTo)) && !remoteClient;
  const signOut = useSignOutChoice();
  return useMemo(() => {
    const pages: Array<PalettePage | false> = [
      inbox && { id: "inbox", label: t("inbox.panel.title") },
      { id: "automations", label: t("sidebar.nav.automations") },
      { id: "apps", label: t("sidebar.nav.apps") },
      files && { id: "files", label: t("sidebar.nav.files") },
      { id: "skills", label: t("sidebar.nav.skills") },
      skillBurgers && { id: "skill-burgers", label: t("skillBurger.list.title") },
      { id: "library", label: t("sidebar.nav.library") },
      { id: "builder", label: t("sidebar.nav.builder") },
      { id: "botLibrary", label: t("builder.shelfTitle") },
      { id: "vscode", label: t("sidebar.nav.vscode") },
      { id: "keychain", label: t("sidebar.nav.keychain") },
      { id: "team-map", label: t("sidebar.nav.teamMap") },
      { id: "work", label: t("work.title") },
      { id: "project-map", label: t("office.projectMap") },
      { id: "published-apps", label: t("sidebar.nav.publishedApps") },
      team && { id: "team-files", label: t("sidebar.nav.teamFiles") },
      { id: "announcements", label: t("announcements.title") },
      { id: "settings", label: t("sidebar.menu.settings") },
      advanced && { id: "new-chat", label: t("sidebar.newChat.title") },
      archived && { id: "archived", label: t("sidebar.archived.title") },
      { id: "shortcuts", label: t("sidebar.menu.shortcuts") },
      { id: "about", label: t("sidebar.menu.aboutApp", { app: productName() }) },
      signOut !== null && { id: "sign-out", signOut,
        label: signOut === "elsewhere" ? t("settings.account.fromHere", { place: t("rail.thisComputer") }) : t("accounts.signOut") },
    ];
    return pages.filter((page): page is PalettePage => Boolean(page));
  }, [inbox, files, skillBurgers, team, advanced, archived, signOut]);
}

export function openPalettePage({ id, signOut }: PalettePage, dispatch: (action: Action) => void): void {
  switch (id) {
    case "inbox": openInbox(); return;
    case "automations": dispatch({ type: "showRoutines", view: "list" }); return;
    case "apps": dispatch({ type: "togglePlugins", open: true }); return;
    case "files": dispatch({ type: "showFiles" }); return;
    case "skills": dispatch({ type: "showSkills" }); return;
    case "skill-burgers": dispatch({ type: "showSkillBurgers" }); return;
    case "keychain": openKeychain(dispatch); return;
    case "library": case "builder": case "botLibrary": case "vscode": showToolsOverlay(id); return;
    case "team-map": dispatch({ type: "showTeamMap" }); return;
    case "work": dispatch({ type: "showWork" }); return;
    case "project-map": dispatch({ type: "showProjectMap" }); return;
    case "published-apps": dispatch({ type: "showPublishedApps" }); return;
    case "team-files": dispatch({ type: "showTeamFiles" }); return;
    case "announcements": dispatch({ type: "showAnnouncements" }); return;
    case "settings": dispatch({ type: "toggleAppSettings", open: true, section: "overview" }); return;
    case "new-chat": case "archived": requestSidebarPanel(id); return;
    case "shortcuts": dispatch({ type: "toggleShortcuts", open: true }); return;
    case "about": openPaletteDialog("about"); return;
    case "sign-out":
      if (signOut === "accounts") void signOutActiveAccount().then((note) => { if (note) openPaletteDialog({ accountsNote: note }); });
      else if (signOut === "elsewhere") void window.ogb?.rail?.openComputer?.("account")?.catch(() => {});
      else if (signOut) openPaletteDialog(`sign-out:${signOut}`);
      return;
  }
}
