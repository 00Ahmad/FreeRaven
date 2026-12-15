import type { LocaleKey } from "@/locales";
import type { SettingsPageId } from "./settings-index";

export type SettingsNavGroupId = "app" | "work" | "money" | "admins";

export interface SettingsNavGroup {
  id: SettingsNavGroupId;
  heading?: LocaleKey;
  pages: readonly SettingsPageId[];
}

/** The two rows above the groups, each with its own picture and status line. */
export const IDENTITY_PAGES = ["account", "overview"] as const satisfies readonly SettingsPageId[];

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  { id: "app", pages: ["app", "appearance", "privacy"] },
  { id: "work", pages: ["ai", "bots", "devices", "desktops", "vault"] },
  { id: "money", pages: ["plan", "usage", "storage", "transfer", "data"] },
  { id: "admins", heading: "people.roleAdmin", pages: ["people", "installations", "features"] },
];

/** The groups as listed: only pages that show here, in the groups' order, and no empty group. */
export function settingsNavGroups(shown: ReadonlySet<SettingsPageId>): SettingsNavGroup[] {
  return SETTINGS_NAV_GROUPS
    .map((group) => ({ ...group, pages: group.pages.filter((page) => shown.has(page)) }))
    .filter((group) => group.pages.length > 0);
}
