import type { Action } from "@/state/store";

export type OfficeView = "team-map" | "work" | "project-map";

export const OFFICE_VIEWS: ReadonlyArray<{ view: OfficeView; action: Action }> = [
  { view: "team-map", action: { type: "showTeamMap" } },
  { view: "work", action: { type: "showWork" } },
  { view: "project-map", action: { type: "showProjectMap" } },
];

export const isOfficeView = (view: string): view is OfficeView => OFFICE_VIEWS.some((each) => each.view === view);
