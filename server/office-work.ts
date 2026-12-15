import type { OfficeGoal, OfficePlan, OfficeRowState, OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { OFFICE_ROW_STATES } from "../shared/office-work.ts";
import { clippedResult, type JobInput } from "./job-view.ts";
import { isTerminal } from "./runtime/tree.ts";
import type { Assignment } from "./runtime/types.ts";

export const OFFICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const GOALS_SHOWN = 20;
const ROWS_SHOWN = 500;
const TASK_CLIP = 120;

export interface OfficeWorkInput extends Pick<JobInput, "activityOf" | "nameOf" | "titleOf"> {
  now: number;
  /** What the coordinator's `office` read gives for `now - OFFICE_WINDOW_MS`. */
  rows: readonly Assignment[];
  /** Security invariant: a goal whose lead conversation fails this is left out, and a row that fails it is only counted. */
  visible(threadId: string): boolean;
  /** The newest plan written in the conversation between `from` and `until` (still open when absent). */
  planOf(threadId: string, from: number, until?: number): OfficePlan | undefined;
}

export function officeRowState(row: Pick<Assignment, "status">, activity: string | undefined): OfficeRowState {
  switch (row.status) {
    case "needs_input": return "needs-you";
    case "running": return activity === "waiting-on-you" ? "needs-you" : "working";
    case "resume": return "working";
    case "queued":
    case "waiting": return "waiting";
    case "completed": return "done";
    case "failed": return "failed";
    case "cancelled": return "stopped";
  }
}

const firstLine = (text: string) => {
  const line = text.trim().split(/\r?\n/, 1)[0]?.trim() ?? "";
  return line.length > TASK_CLIP ? `${line.slice(0, TASK_CLIP - 1).trimEnd()}…` : line;
};

function isGoal(root: Assignment, tree: readonly Assignment[]): boolean {
  return root.origin.kind === "person" && (!isTerminal(root) || tree.length > 1);
}

function openGoalState(states: readonly OfficeRowState[]): OfficeRowState {
  if (states.includes("needs-you")) return "needs-you";
  return states.includes("working") ? "working" : "waiting";
}

export function officeWork(input: OfficeWorkInput): OfficeWorkView {
  const nameOf = (botId: string) => input.nameOf(botId) ?? botId;
  const trees = new Map<string, Assignment[]>();
  for (const row of input.rows) trees.set(row.rootId, [...(trees.get(row.rootId) ?? []), row]);
  const kept = [...trees.values()].flatMap((tree) => {
    const root = tree.find((row) => !row.parentId);
    return root && isGoal(root, tree) && input.visible(root.assignee.destination.threadId) ? [{ root, tree }] : [];
  }).sort((a, b) => b.root.createdAt - a.root.createdAt).slice(0, GOALS_SHOWN);

  const describe = (row: Assignment): OfficeWorkRow => {
    const { destination } = row.assignee;
    const state = officeRowState(row, input.activityOf(row));
    const result = isTerminal(row) || row.status === "waiting" || row.status === "needs_input" ? row.result.trim() : "";
    return {
      id: row.id, botId: row.assignee.botId, botName: nameOf(row.assignee.botId), threadId: destination.threadId,
      ...(destination.groupId ? { groupId: destination.groupId } : {}),
      task: (row.parentId ? firstLine(row.brief) || input.titleOf(row)?.trim() : input.titleOf(row)?.trim() || firstLine(row.brief)) ?? "", state,
      ...(state === "needs-you" && row.question ? { question: row.question } : {}),
      ...(result ? { result: clippedResult(result) } : {}),
      ...(row.startedAt !== undefined ? { startedAt: row.startedAt } : {}),
      ...(row.finishedAt !== undefined ? { finishedAt: row.finishedAt } : {}),
    };
  };

  const goals = kept.map(({ root, tree }): OfficeGoal => {
    const shown = tree.filter((row) => input.visible(row.assignee.destination.threadId));
    const rows = shown.slice(-ROWS_SHOWN).map(describe);
    const counts = Object.fromEntries(OFFICE_ROW_STATES.map((state) => [state, 0])) as Record<OfficeRowState, number>;
    for (const row of rows) counts[row.state] += 1;
    const lead = root.assignee;
    const open = !isTerminal(root);
    const plan = input.planOf(lead.destination.threadId, root.createdAt, open ? undefined : root.finishedAt);
    return {
      id: root.id, title: input.titleOf(root)?.trim() || firstLine(root.brief),
      lead: { botId: lead.botId, name: nameOf(lead.botId) }, threadId: lead.destination.threadId,
      ...(lead.destination.groupId ? { groupId: lead.destination.groupId } : {}),
      startedAt: root.createdAt, ...(!open && root.finishedAt !== undefined ? { finishedAt: root.finishedAt } : {}),
      state: open ? openGoalState(rows.map((row) => row.state)) : officeRowState(root, undefined),
      counts, ...(plan ? { plan } : {}), rows, hidden: tree.length - shown.length,
    };
  });
  return { now: input.now, goals };
}
