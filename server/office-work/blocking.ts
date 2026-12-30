import type { OfficeRowState, OfficeWorkRow } from "../../shared/office-work.ts";

const FIRST: Record<OfficeRowState, number> = { "needs-you": 0, failed: 1, waiting: 2, working: 3, done: 4, stopped: 5 };

interface Walked {
  chain?: string[];
  moving: boolean;
}

const stuckItself = (row: OfficeWorkRow) => row.state === "needs-you" || (row.state === "failed" && !row.replacedBy);
const oldestFirst = (a: OfficeWorkRow, b: OfficeWorkRow) => FIRST[a.state] - FIRST[b.state] || (a.stateSince ?? 0) - (b.stateSince ?? 0);

/** The rows from the lead's down to the first one the goal is stuck on: one that waits on the person, one that failed and
 * was not sent again, or one that waits while nothing under it or before it runs. Undefined while everything still moves. */
export function blockingChain(rows: readonly OfficeWorkRow[], leadId: string): string[] | undefined {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const under = new Map<string, OfficeWorkRow[]>();
  for (const row of rows) {
    if (!row.parentId) continue;
    const siblings = under.get(row.parentId);
    if (siblings) siblings.push(row);
    else under.set(row.parentId, [row]);
  }
  const walked = new Map<string, Walked>();

  const walk = (row: OfficeWorkRow): Walked => {
    const known = walked.get(row.id);
    if (known) return known;
    walked.set(row.id, { moving: false });
    const result = settle(row);
    walked.set(row.id, result);
    return result;
  };

  const settle = (row: OfficeWorkRow): Walked => {
    if (row.state === "stopped") return { moving: false };
    if (stuckItself(row)) return { chain: [row.id], moving: false };
    const before = row.state === "waiting" ? (row.needs ?? []).flatMap((id) => byId.get(id) ?? []) : [];
    let moving = row.state === "working";
    for (const next of [...before, ...(under.get(row.id) ?? [])].toSorted(oldestFirst)) {
      const step = walk(next);
      if (step.chain) return { chain: [row.id, ...step.chain], moving: true };
      moving ||= step.moving;
    }
    return row.state === "waiting" && !moving ? { chain: [row.id], moving: false } : { moving };
  };

  const lead = byId.get(leadId);
  return lead ? walk(lead).chain : undefined;
}
