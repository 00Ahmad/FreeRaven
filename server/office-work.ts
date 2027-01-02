import type { OfficeGoal, OfficeRowState, OfficeWorkView } from "../shared/office-work.ts";
import { OFFICE_ROW_STATES } from "../shared/office-work.ts";
import { blockingChain } from "./office-work/blocking.ts";
import { goalDepartments } from "./office-work/departments.ts";
import { shownGoals, type GoalTree } from "./office-work/goals.ts";
import type { OfficeWorkInput } from "./office-work/input.ts";
import { OFFICE_REACH } from "./office-work/range.ts";
import { withRechecks } from "./office-work/rechecks.ts";
import { nameIn, requestLine, rowsOf, writerIn } from "./office-work/row.ts";
import { officeRowState, openGoalState } from "./office-work/row-state.ts";
import { shownSingles } from "./office-work/singles.ts";
import { officeTrees, type OfficeTree } from "./office-work/trees.ts";
import { isTerminal } from "./runtime/tree.ts";

function goalOf(tree: GoalTree, input: OfficeWorkInput): OfficeGoal {
  const { root } = tree;
  const { botId, destination: { threadId, groupId } } = root.assignee;
  const rows = rowsOf(tree, input);
  const counts = Object.fromEntries(OFFICE_ROW_STATES.map((state) => [state, 0])) as Record<OfficeRowState, number>;
  for (const row of rows) counts[row.state] += 1;
  const finishedAt = isTerminal(root) ? root.finishedAt : undefined;
  const run = input.workflowOf?.(threadId);
  const plan = run?.plan ?? input.planOf(threadId, tree.planFrom, finishedAt, writerIn(root));
  const blocking = isTerminal(root) ? undefined : blockingChain(rows, root.id);
  return {
    id: root.id, title: input.titleOf(root)?.trim() || requestLine(root.brief),
    lead: { botId, name: nameIn(input)(botId) }, threadId, ...(groupId ? { groupId } : {}),
    startedAt: tree.startedAt, ...(finishedAt !== undefined ? { finishedAt } : {}),
    state: isTerminal(root) ? officeRowState(root, undefined) : openGoalState(rows.map((row) => row.state)),
    counts, ...(plan ? { plan } : {}), rows, hidden: tree.hidden.size, departments: goalDepartments(rows[0]!, rows),
    ...(blocking ? { blocking } : {}), ...(run ? { workflow: { id: run.id, name: run.name, runId: run.runId } } : {}),
  };
}

export function officeWork(input: OfficeWorkInput): OfficeWorkView {
  const reach = OFFICE_REACH[input.range ?? "today"];
  const trees = officeTrees(input.checkOf ? withRechecks(input.rows, input.checkOf) : input.rows, input.visible);
  const workflow = (tree: OfficeTree) => Boolean(input.workflowOf?.(tree.root.assignee.destination.threadId));
  const { shown, more } = shownGoals(trees, reach.goals, workflow);
  return {
    now: input.now,
    goals: shown.map((tree) => goalOf(tree, input)),
    singles: shownSingles(trees, shown, reach.singles, workflow).flatMap((tree) => rowsOf(tree, input)),
    ...(more ? { moreGoals: more } : {}),
  };
}
