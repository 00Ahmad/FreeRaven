import { isTerminal } from "../runtime/tree.ts";
import type { Assignment } from "../runtime/types.ts";
import { isGoal, ROWS_PER_READ, treeOf, type OfficeTree, type WorkflowTree } from "./trees.ts";

/** Everything a person asked for in one conversation with a lead, read as one tree. */
export interface GoalTree extends OfficeTree {
  /** When the person first asked. */
  startedAt: number;
  /** When the oldest request still open was made: a plan from before it belongs to work that ended. */
  planFrom: number;
}

const conversationOf = ({ root: { assignee } }: OfficeTree) => JSON.stringify([assignee.botId, assignee.destination.threadId]);
const byAge = (a: OfficeTree, b: OfficeTree) => a.root.createdAt - b.root.createdAt;

/** The request that speaks for the lead: one that waits on the person, else the newest open one, else the newest. */
function speakingRoot(roots: readonly Assignment[]): Assignment {
  const open = roots.filter((root) => !isTerminal(root));
  return open.findLast((root) => root.status === "needs_input") ?? open.at(-1) ?? roots.at(-1)!;
}

/** The first request gives the goal its id and scope, so a follow-up or another try stays in the goal it is about. */
function joined(requests: readonly OfficeTree[]): GoalTree {
  const trees = requests.toSorted(byAge);
  const roots = trees.map((tree) => tree.root);
  const [first] = roots as [Assignment];
  const planFrom = (roots.find((root) => !isTerminal(root)) ?? roots.at(-1)!).createdAt;
  if (trees.length === 1) return { ...trees[0]!, startedAt: first.createdAt, planFrom };
  const rootIds = new Set(roots.map((root) => root.id));
  const lead: Assignment = { ...speakingRoot(roots), id: first.id, rootId: first.id, brief: first.brief };
  const handedOut = trees.flatMap((tree) => tree.rows).filter((row) => !rootIds.has(row.id))
    .map((row) => row.parentId && rootIds.has(row.parentId) ? { ...row, parentId: first.id } : row);
  const hidden = new Set(trees.flatMap((tree) => [...tree.hidden]));
  return { ...treeOf(lead, [lead, ...handedOut], (row) => !hidden.has(row.id)), startedAt: first.createdAt, planFrom };
}

function goalTrees(trees: readonly OfficeTree[], workflow?: WorkflowTree): GoalTree[] {
  const conversations = new Map<string, OfficeTree[]>();
  for (const tree of trees.filter((one) => isGoal(one, workflow))) {
    const requests = conversations.get(conversationOf(tree));
    if (requests) requests.push(tree);
    else conversations.set(conversationOf(tree), [tree]);
  }
  return [...conversations.values()].map(joined);
}

const newestFirst = (a: OfficeTree, b: OfficeTree) => byAge(b, a);
const openFirst = (a: OfficeTree, b: OfficeTree) => Number(isTerminal(a.root)) - Number(isTerminal(b.root)) || newestFirst(a, b);

/** The goals one read lists, newest first; when they are too many, finished ones give way to open ones. */
export function shownGoals(trees: readonly OfficeTree[], limit: number, workflow?: WorkflowTree): { shown: GoalTree[]; more: number } {
  const goals = goalTrees(trees, workflow).sort(openFirst);
  const shown: GoalTree[] = [];
  let rows = 0;
  for (const goal of goals) {
    rows += goal.listed.size;
    if (shown.length === limit || (shown.length > 0 && rows > ROWS_PER_READ)) break;
    shown.push(goal);
  }
  return { shown: shown.sort(newestFirst), more: goals.length - shown.length };
}
