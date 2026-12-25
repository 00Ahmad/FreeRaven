import { isSingle, type OfficeTree } from "./trees.ts";

const threadOf = ({ root }: OfficeTree) => root.assignee.destination.threadId;
const endedAt = ({ root }: OfficeTree) => root.finishedAt ?? root.createdAt;

/** Finished requests one bot did alone: the newest per conversation, newest first, none from a conversation that already
 * leads a listed goal. */
export function shownSingles(trees: readonly OfficeTree[], goals: readonly OfficeTree[], limit: number): OfficeTree[] {
  const taken = new Set(goals.map(threadOf));
  const shown: OfficeTree[] = [];
  for (const tree of trees.filter(isSingle).sort((a, b) => endedAt(b) - endedAt(a))) {
    if (shown.length === limit) break;
    if (taken.has(threadOf(tree))) continue;
    taken.add(threadOf(tree));
    shown.push(tree);
  }
  return shown;
}
