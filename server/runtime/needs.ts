// Work handed over to start only once other work of the same tree has ended.
import { isIdStart } from "../peer-roster.ts";
import { awaited, clip, isTerminal } from "./tree.ts";
import type { Assignment } from "./types.ts";

export const NEEDS_MAX = 8;

export interface AssignmentLookup {
  get(id: string): Assignment | undefined;
  children(id: string): Assignment[];
}

const heldNeeds = (n: Assignment): readonly string[] => n.status === "queued" && n.executions === 0 ? n.needs ?? [] : [];

/** Whether `from` cannot end before `target` has: through what it is held for, and the work it waits to get back. */
export function dependsOn(rows: AssignmentLookup, from: string, target: string): boolean {
  const seen = new Set<string>();
  const next = [from];
  for (let id = next.pop(); id !== undefined; id = next.pop()) {
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const n = rows.get(id);
    if (!n || isTerminal(n)) continue;
    next.push(...heldNeeds(n), ...awaited(rows.children(id)).map(child => child.id));
  }
  return false;
}

/** The unfinished work that holds `n` back. A need that itself waits on `n` holds nothing: neither would ever start. */
export function openNeeds(rows: AssignmentLookup, n: Assignment): Assignment[] {
  return heldNeeds(n).flatMap(id => {
    const need = rows.get(id);
    return need && !isTerminal(need) && !dependsOn(rows, id, n.id) ? [need] : [];
  });
}

/** When the last of what held `n` ended; 0 when nothing did. */
export const needsEndedAt = (rows: AssignmentLookup, n: Assignment): number =>
  Math.max(0, ...heldNeeds(n).map(id => rows.get(id)?.finishedAt ?? 0));

export const heldForNeeds = (open: readonly Assignment[]): string =>
  `waiting for ${open.length === 1 ? "assignment" : "assignments"} ${open.map(need => need.id).join(", ")} to end`;

/** The one row `raw` names: its id in any case, else the only one whose id starts with it. */
function named(tree: readonly Assignment[], raw: string): Assignment | undefined {
  const wanted = raw.trim().toLowerCase();
  const exact = tree.find(row => row.id.toLowerCase() === wanted);
  if (exact || !isIdStart(wanted)) return exact;
  const starting = tree.filter(row => row.id.toLowerCase().startsWith(wanted));
  return starting.length === 1 ? starting[0] : undefined;
}

/** Which of the `wanted` ids new work under the last of `lineage` can wait for, and the ones it cannot. `returns`: that
 * parent waits for the new work, so nothing that waits on the parent may hold it. */
export function takeNeeds(rows: AssignmentLookup, tree: readonly Assignment[], lineage: readonly Assignment[], wanted: readonly string[], returns: boolean): { needs: string[]; dropped: string[] } {
  const above = new Set(lineage.map(row => row.id));
  const parent = lineage.at(-1);
  const needs = new Set<string>();
  const dropped: string[] = [];
  for (const raw of wanted) {
    const need = named(tree, raw);
    if (need && needs.has(need.id)) continue;
    const usable = need && !above.has(need.id) && needs.size < NEEDS_MAX && !(returns && parent && dependsOn(rows, need.id, parent.id));
    if (usable) needs.add(need.id); else dropped.push(raw);
  }
  return { needs: [...needs], dropped };
}

export type NeedEnd = "finished" | "failed" | "stopped" | "unfinished" | "unknown";
export interface NeedReport { id: string; who?: string; end: NeedEnd }

function endOf(need: Assignment | undefined): NeedEnd {
  switch (need?.status) {
    case undefined: return "unknown";
    case "completed": return "finished";
    case "failed": return "failed";
    case "cancelled": return "stopped";
    default: return "unfinished";
  }
}

/** How each piece of work `n` was to wait for ended. */
export function needReports(rows: AssignmentLookup, n: Assignment, nameOf: (need: Assignment, parent?: Assignment) => string): NeedReport[] {
  return (n.needs ?? []).map(id => {
    const need = rows.get(id);
    return { id, end: endOf(need), ...(need ? { who: nameOf(need, need.parentId ? rows.get(need.parentId) : undefined) } : {}) };
  });
}

const DROPPED_SHOWN = 3;
const DROPPED_ID_MAX = 12;

/** What the bot that handed the work out reads about its wait. */
export function waitReceipt(open: number, recorded: number, dropped: readonly string[]): string | undefined {
  const starts = open > 0 ? `starts once ${open} earlier ${open === 1 ? "assignment has" : "assignments have"} ended`
    : recorded > 0 ? "what it was to wait for has already ended, so nothing holds it" : undefined;
  const more = dropped.length > DROPPED_SHOWN ? ` and ${dropped.length - DROPPED_SHOWN} more` : "";
  const ignored = dropped.length ? `cannot wait for ${dropped.slice(0, DROPPED_SHOWN).map(id => clip(id, DROPPED_ID_MAX)).join(", ")}${more} (not earlier work of this request, or it waits on you)` : undefined;
  return [starts, ignored].filter(Boolean).join("; ") || undefined;
}
