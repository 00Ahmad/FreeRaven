import type { RailPlace } from "@/lib/places";

export type PlaceSettingsRow = "rename" | "color" | "plan" | "together" | "makeHome" | "shutDown" | "remove";

export function placeSettingsGroups(place: RailPlace): PlaceSettingsRow[][] {
  const together = place.together !== undefined;
  if (place.profile) return [["rename", "color", "plan"], together ? ["together"] : [], ["shutDown", "remove"]].filter((group) => group.length > 0) as PlaceSettingsRow[][];
  const groups: PlaceSettingsRow[][] = [
    [...(place.renames ? ["rename" as const] : []), ...(place.paint ? ["color" as const] : [])],
    [...(together ? ["together" as const] : []), ...(place.makeHome ? ["makeHome" as const] : [])],
    place.removable ? ["remove"] : [],
  ];
  return groups.filter((group) => group.length > 0);
}

export const placeHasSettings = (place: RailPlace | null): place is RailPlace => Boolean(place && placeSettingsGroups(place).length > 0);
