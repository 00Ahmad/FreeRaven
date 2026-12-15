import type { LocaleKey } from "@/locales";

export type InspectorLens = "run" | "events" | "raw";
export type ActivityTab = "activity" | InspectorLens;

export const ACTIVITY_TABS: readonly ActivityTab[] = ["activity", "run", "events", "raw"];

export const shownTabs = (forkOpen: boolean): readonly ActivityTab[] => (forkOpen ? ["activity"] : ACTIVITY_TABS);

export const ACTIVITY_TAB_LABEL: Record<ActivityTab, LocaleKey> = {
  activity: "activity.panel.title",
  run: "inspector.run.title",
  events: "inspector.tab.events",
  raw: "inspector.tab.raw",
};

export const isInspectorTab = (tab: ActivityTab): tab is InspectorLens => tab !== "activity";

export function tabForOpen(open: { activity: boolean; inspector: boolean }, current: ActivityTab): ActivityTab {
  if (open.activity) return "activity";
  if (open.inspector && current === "activity") return "run";
  return current;
}

export function nextTabIndex(key: string, current: number, count: number): number {
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current + count - 1) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}
