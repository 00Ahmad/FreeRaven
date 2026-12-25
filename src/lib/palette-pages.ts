import type { SignOutChoice } from "./sign-out-choice";

export type PalettePageId =
  | "inbox" | "automations" | "apps" | "files" | "skills" | "skill-burgers" | "library" | "builder" | "botLibrary" | "vscode" | "keychain"
  | "team-map" | "work" | "project-map" | "published-apps" | "team-files" | "announcements" | "settings"
  | "new-chat" | "archived" | "shortcuts" | "about" | "sign-out";

/** `signOut`: which of the account menu's Sign out the "sign-out" page runs. */
export type PalettePage = { id: PalettePageId; label: string; signOut?: Exclude<SignOutChoice, null> };

/** The pages whose label, or English id, holds the typed text; all of them before anything is typed. */
export function matchPages(pages: readonly PalettePage[], query: string): PalettePage[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...pages];
  return pages.filter((page) => page.label.toLowerCase().includes(q) || page.id.replaceAll("-", " ").includes(q));
}
