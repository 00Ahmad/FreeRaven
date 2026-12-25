import { useMemo } from "react";

import { isPlaceId } from "@/lib/place-chat";
import { buildTeamMapSections, type TeamMapSection } from "@/lib/team-map";
import type { Bot } from "@/state/store";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { onTeamMap } from "@/state/team-side";

/** The office's bots and its departments in the sidebar's order, empty ones included. */
export function useOfficeSections(): { bots: Bot[]; sections: TeamMapSection<Bot>[] } {
  const state = useStoreSelector((store) => ({ bots: store.bots, sections: store.sections, groups: store.groups, team: Boolean(store.config?.team) }), sameFields);
  // On a Team Cloud a bot nobody else can use stays under "Just me", off the team's map.
  const bots = useMemo(() => state.bots.filter((bot) => !bot.hidden && !isPlaceId(bot.id) && onTeamMap(bot, state.team)), [state.bots, state.team]);
  const sections = useMemo(() => {
    const names = [...new Set([...(state.sections ?? []), ...state.groups.flatMap((group) => group.section ? [group.section] : [])])];
    const order = (key: string) => key === "" ? -1 : names.includes(key) ? names.indexOf(key) : names.length;
    return buildTeamMapSections(bots, names).sort((a, b) => order(a.key) - order(b.key));
  }, [bots, state.sections, state.groups]);
  return { bots, sections };
}
