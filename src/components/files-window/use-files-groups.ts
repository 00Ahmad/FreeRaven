import { useMemo } from "react";

import { filterableDepartments } from "@/lib/department-filter";
import type { Bot } from "@/state/store";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { filesGroups, type FilesGroup } from "./files-places";

export function useFilesGroups(cloud: boolean, computerBot: Bot | undefined): FilesGroup[] {
  const { team, bots, sections } = useStoreSelector((s) => ({ team: Boolean(s.config?.team), bots: s.bots, sections: s.sections }), sameFields);
  const departments = useMemo(
    () => filterableDepartments(bots, [...new Set([...(sections ?? []), ...bots.flatMap((bot) => (bot.section ? [bot.section] : []))])]).names,
    [bots, sections],
  );
  const computerBotId = computerBot?.id ?? null;
  return useMemo(() => filesGroups({ cloud, team, departments, computerBotId }), [cloud, team, departments, computerBotId]);
}
