import type { OfficeWorkRow } from "../../shared/office-work.ts";
import type { Assignment } from "../runtime/types.ts";
import type { OfficeTree } from "./trees.ts";

/** The other rows of its tree a row names. Security invariant: only a row this reader is also given is named; one they may
 * not open is counted at most, and one the read does not hold is left out. */
export function rowReferences(row: Assignment, { listed, hidden }: Pick<OfficeTree, "listed" | "hidden">, nameOf: (botId: string) => string): Pick<OfficeWorkRow, "parentId" | "handedBy" | "needs" | "hiddenNeeds"> {
  const parent = row.parentId ? listed.get(row.parentId) : undefined;
  const needs = row.needs?.filter((id) => listed.has(id)) ?? [];
  const hiddenNeeds = row.needs?.filter((id) => hidden.has(id)).length ?? 0;
  return {
    ...(parent ? { parentId: parent.id, handedBy: { botId: parent.assignee.botId, name: nameOf(parent.assignee.botId) } } : {}),
    ...(needs.length ? { needs } : {}),
    ...(hiddenNeeds ? { hiddenNeeds } : {}),
  };
}
