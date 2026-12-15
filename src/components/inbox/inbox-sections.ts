import type { LocaleKey } from "@/locales";

export type InboxSection = "all" | "for-you" | "active" | "finished" | "my-work" | "notifications";

/** What the Inbox list is made of, top to bottom. */
export type InboxPart = "from-app" | "pinned" | "for-you" | "activity" | "filter" | "active" | "finished" | "done";

const PARTS: Record<Exclude<InboxSection, "my-work" | "notifications">, readonly InboxPart[]> = {
  all: ["from-app", "pinned", "for-you", "activity", "filter", "active", "finished", "done"],
  "for-you": ["from-app", "for-you"],
  active: ["pinned", "filter", "active"],
  finished: ["activity", "filter", "finished", "done"],
};

export const SECTION_LABELS: Record<InboxSection, LocaleKey> = {
  all: "inbox.myWork.allTab",
  "for-you": "inbox.group.forYou",
  active: "attention.title",
  finished: "inbox.filter.finished",
  "my-work": "inbox.myWork.tab",
  notifications: "notifications.title",
};

export function inboxSections(myWork: boolean, notifications: boolean): InboxSection[] {
  return ["all", "for-you", "active", "finished", ...(myWork ? ["my-work" as const] : []), ...(notifications ? ["notifications" as const] : [])];
}

export function asInboxSection(section: string | undefined, shown: readonly InboxSection[]): InboxSection {
  return shown.find((one) => one === section) ?? "all";
}

export function sectionShows(section: InboxSection, part: InboxPart): boolean {
  return section !== "my-work" && section !== "notifications" && PARTS[section].includes(part);
}
