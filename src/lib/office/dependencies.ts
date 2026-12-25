import type { OfficeWorkRow } from "../../../shared/office-work";
import { isOpenRow } from "./status";

type Rows = readonly OfficeWorkRow[];

/** The rows this one still waits for. */
export function openNeeds(row: OfficeWorkRow, rows: Rows): OfficeWorkRow[] {
  const needs = new Set(row.needs);
  return rows.filter((each) => needs.has(each.id) && isOpenRow(each));
}

/** Every row handed over to wait for this one, finished or not. */
export const neededBy = (row: OfficeWorkRow, rows: Rows): OfficeWorkRow[] => rows.filter((each) => each.needs?.includes(row.id));

/** The open rows that can't go on until this one is finished, through the rows between them. */
export function heldUpBy(row: OfficeWorkRow, rows: Rows): OfficeWorkRow[] {
  if (!isOpenRow(row)) return [];
  const held = new Map<string, OfficeWorkRow>();
  const queue = [row];
  while (queue.length) {
    for (const next of neededBy(queue.shift()!, rows)) {
      if (next.id === row.id || held.has(next.id) || !isOpenRow(next)) continue;
      held.set(next.id, next);
      queue.push(next);
    }
  }
  return [...held.values()];
}
