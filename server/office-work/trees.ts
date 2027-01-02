import { isTerminal } from "../runtime/tree.ts";
import type { Assignment } from "../runtime/types.ts";

const ROWS_PER_GOAL = 500;
export const ROWS_PER_READ = 1_000;

/** One root and what was handed out under it, as one reader may see it. Security invariant: a row in `hidden` is only ever
 * counted, and a row may name another only when that one is in `listed`. */
export interface OfficeTree {
  root: Assignment;
  rows: readonly Assignment[];
  listed: ReadonlyMap<string, Assignment>;
  hidden: ReadonlySet<string>;
}

export function treeOf(root: Assignment, rows: readonly Assignment[], visible: (row: Assignment) => boolean): OfficeTree {
  const shown: Assignment[] = [];
  const hidden = new Set<string>();
  for (const row of rows) {
    if (!visible(row)) hidden.add(row.id);
    else if (row !== root) shown.push(row);
  }
  return { root, rows, listed: new Map([root, ...shown.slice(-(ROWS_PER_GOAL - 1))].map((row) => [row.id, row])), hidden };
}

/** Every tree whose lead conversation the reader may open. */
export function officeTrees(rows: readonly Assignment[], visible: (threadId: string) => boolean): OfficeTree[] {
  const byRoot = new Map<string, Assignment[]>();
  for (const row of rows) {
    const tree = byRoot.get(row.rootId);
    if (tree) tree.push(row);
    else byRoot.set(row.rootId, [row]);
  }
  return [...byRoot.values()].flatMap((tree) => {
    const root = tree.find((row) => !row.parentId);
    return root && visible(root.assignee.destination.threadId) ? [treeOf(root, tree, (row) => visible(row.assignee.destination.threadId))] : [];
  });
}

const personAsked = ({ root }: OfficeTree): boolean => root.origin.kind === "person";
/** A workflow run's request is always a goal, whoever started it. */
export type WorkflowTree = (tree: OfficeTree) => boolean;
export const isGoal = (tree: OfficeTree, workflow: WorkflowTree = () => false): boolean =>
  workflow(tree) || (personAsked(tree) && (!isTerminal(tree.root) || tree.rows.length > 1));
export const isSingle = (tree: OfficeTree, workflow: WorkflowTree = () => false): boolean =>
  !workflow(tree) && personAsked(tree) && isTerminal(tree.root) && tree.rows.length === 1;
