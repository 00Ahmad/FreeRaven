import type { TeamMapBot, TeamMapSection } from "../team-map";

export interface MapScope<T extends TeamMapBot> {
  sections: TeamMapSection<T>[];
  bots: T[];
}

/** The departments and bots on the map: everything, or only the department picked. */
export function mapScope<T extends TeamMapBot>(sections: TeamMapSection<T>[], bots: T[], department: string | null): MapScope<T> {
  if (department === null) return { sections, bots };
  const shown = sections.filter((section) => section.key === department);
  return { sections: shown, bots: shown.flatMap((section) => [...section.chiefs, ...section.members]) };
}
