export const TEAM_SCOPE_ALL = "all";

export type FilesPlace =
  | { kind: "shared" }
  | { kind: "outputs" }
  | { kind: "team"; scope: string }
  | { kind: "computer"; botId: string };

export type FilesGroupId = "files" | "team" | "computers";

export interface FilesGroup {
  id: FilesGroupId;
  places: FilesPlace[];
}

export interface FilesPlaceFacts {
  cloud: boolean;
  team: boolean;
  departments: readonly string[];
  computerBotId: string | null;
}

export function filesGroups(facts: FilesPlaceFacts): FilesGroup[] {
  const groups: FilesGroup[] = [];
  if (facts.cloud) groups.push({ id: "files", places: [{ kind: "shared" }, { kind: "outputs" }] });
  if (facts.team) {
    groups.push({
      id: "team",
      places: [TEAM_SCOPE_ALL, ...facts.departments].map((scope) => ({ kind: "team", scope })),
    });
  }
  if (facts.computerBotId) groups.push({ id: "computers", places: [{ kind: "computer", botId: facts.computerBotId }] });
  return groups;
}

export function placeKey(place: FilesPlace): string {
  switch (place.kind) {
    case "shared": case "outputs": return place.kind;
    case "team": return `team:${place.scope}`;
    case "computer": return `computer:${place.botId}`;
  }
}

export function placeToShow(groups: readonly FilesGroup[], wanted: FilesPlace): FilesPlace | null {
  const places = groups.flatMap((group) => group.places);
  const key = placeKey(wanted);
  return places.find((place) => placeKey(place) === key)
    ?? places.find((place) => place.kind === wanted.kind)
    ?? places[0]
    ?? null;
}
