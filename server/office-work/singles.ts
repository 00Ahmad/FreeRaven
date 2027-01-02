import { isSingle, type OfficeTree, type WorkflowTree } from "./trees.ts";

const threadOf = ({ root }: OfficeTree) => root.assignee.destination.threadId;
const endedAt = ({ root }: OfficeTree) => root.finishedAt ?? root.createdAt;

/** Finished requests one bot did alone: the newest per conversation, newest first, none from a conversation that already
 * leads a listed goal. */
export function shownSingles(trees: readonly OfficeTree[], goals: readonly OfficeTree[], limit: number, workflow?: WorkflowTree): OfficeTree[] {
  const taken = new Set(goals.map(threadOf));
  const shown: OfficeTree[] = [];
  for (const tree of trees.filter((tree) => isSingle(tree, workflow)).sort((a, b) => endedAt(b) - endedAt(a))) {
    if (shown.length === limit) break;
    if (taken.has(threadOf(tree))) continue;
    taken.add(threadOf(tree));
    shown.push(tree);
  }
  return shown;
}
