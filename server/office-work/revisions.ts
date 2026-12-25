import type { OfficeWorkRow } from "../../shared/office-work.ts";
import type { Assignment } from "../runtime/types.ts";

export type RowRevisions = Pick<OfficeWorkRow, "revisions" | "replacedBy">;

const chainOf = ({ assignee }: Assignment) => JSON.stringify([assignee.botId, assignee.destination.threadId]);
const endedShort = (row: Assignment) => row.status === "failed" || row.status === "cancelled";
const sameRequest = (a: Assignment, b: Assignment) => a.brief.trim() === b.brief.trim();

/** One bot's work in one conversation, oldest first. Each new try takes the place of one earlier row at most, so a failure
 * nobody sent again stays in view. */
function chainRevisions(chain: readonly Assignment[]): Array<[string, RowRevisions]> {
  const counts = new Map<string, number>();
  const replacedBy = new Map<string, string>();
  chain.forEach((row, index) => {
    const unanswered = chain.slice(0, index).filter((earlier) => endedShort(earlier) && !replacedBy.has(earlier.id));
    const replaced = unanswered.findLast((earlier) => sameRequest(earlier, row)) ?? (row.rework ? unanswered.at(-1) : undefined);
    if (replaced) replacedBy.set(replaced.id, row.id);
    const before = replaced ?? (row.rework ? chain[index - 1] : undefined);
    counts.set(row.id, before || row.rework ? (before ? counts.get(before.id)! : 0) + 1 : 0);
  });
  return chain.map(({ id }) => {
    const next = replacedBy.get(id);
    return [id, { revisions: counts.get(id)!, ...(next ? { replacedBy: next } : {}) }];
  });
}

/** How often each piece of one goal's work was sent back, and what took the place of one that failed or was stopped. */
export function treeRevisions(tree: readonly Assignment[]): ReadonlyMap<string, RowRevisions> {
  const chains = new Map<string, Assignment[]>();
  for (const row of tree.toSorted((a, b) => a.createdAt - b.createdAt)) {
    const chain = chains.get(chainOf(row));
    if (chain) chain.push(row);
    else chains.set(chainOf(row), [row]);
  }
  return new Map([...chains.values()].flatMap(chainRevisions));
}
