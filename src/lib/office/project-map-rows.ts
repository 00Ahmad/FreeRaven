import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { heldUpBy } from "./dependencies";
import { isCurrentRow, needsAttention } from "./status";

export const isLeadRow = (row: Pick<OfficeWorkRow, "id">, goal: Pick<OfficeGoal, "id">): boolean => row.id === goal.id;

function currentId(id: string, byId: ReadonlyMap<string, OfficeWorkRow>): string {
  const seen = new Set([id]);
  let current = id;
  for (;;) {
    const next = byId.get(current)?.replacedBy;
    if (next === undefined || !byId.has(next) || seen.has(next)) return current;
    seen.add(next);
    current = next;
  }
}

export function resolveRow(row: OfficeWorkRow, goal: Pick<OfficeGoal, "id" | "rows">): OfficeWorkRow {
  return resolveIn(row, goal.id, new Map(goal.rows.map((each) => [each.id, each])));
}

function resolveIn(row: OfficeWorkRow, goalId: string, byId: ReadonlyMap<string, OfficeWorkRow>): OfficeWorkRow {
  if (row.id === goalId) return row;
  const named = (id: string) => {
    const current = currentId(id, byId);
    return byId.has(current) && current !== row.id ? current : undefined;
  };
  const needs = [...new Set((row.needs ?? []).flatMap((id) => named(id) ?? []))].filter((id) => id !== goalId);
  return { ...row, needs, parentId: (row.parentId && named(row.parentId)) || goalId };
}

export function liveRows(goal: Pick<OfficeGoal, "id" | "rows">): OfficeWorkRow[] {
  const byId = new Map(goal.rows.map((row) => [row.id, row]));
  return [...byId.values()].filter(isCurrentRow).map((row) => resolveIn(row, goal.id, byId));
}

export function holdingCount(row: OfficeWorkRow, live: readonly OfficeWorkRow[], now: number): number {
  return needsAttention(row, now) ? heldUpBy(row, live).length : 0;
}

export function needingAttention(goals: readonly Pick<OfficeGoal, "id" | "rows">[], now: number): string[] {
  const ids = new Set(goals.flatMap(liveRows).filter((row) => needsAttention(row, now)).map((row) => row.id));
  return [...ids].sort();
}
