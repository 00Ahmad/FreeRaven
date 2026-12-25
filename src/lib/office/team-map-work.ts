import type { OfficeGoal, OfficeWorkRow, OfficeWorkView } from "../../../shared/office-work";
import { heldUpBy } from "./dependencies";
import { tryAgainAction } from "./row-actions";
import { currentStep, isCurrentRow, isOpenRow, needsAttention, rowStatus, type RowStatus } from "./status";
import { goalProgress } from "./work-list";

/** A failure older than this is history, even while the office shows a longer range. */
export const RECENT_FAILURE_MS = 24 * 60 * 60_000;
export const MAX_GOAL_LINES = 4;

export interface BotRow {
  row: OfficeWorkRow;
  goal?: OfficeGoal;
  status: RowStatus;
}

export interface TaskWork extends BotRow {
  kind: "task";
  /** The bot's other current rows. */
  more: number;
  holding: number;
  /** The row can be settled with buttons on the card. */
  answerable: boolean;
}

export interface GoalLine {
  goal: OfficeGoal;
  step?: string;
  done: number;
  total: number;
  needsYou: number;
  /** The row the goal's line opens; absent when the reader can open none of them. */
  rowId?: string;
}

export interface GoalsWork {
  kind: "goals";
  lines: GoalLine[];
  total: number;
  /** Goals without a line, and rows other bots handed to this one. */
  more: number;
}

export type BotWork = TaskWork | GoalsWork;

const PRESSING: readonly RowStatus[] = ["needs-you", "failed", "quiet", "working", "waiting"];

function isPressing(row: OfficeWorkRow, goal: OfficeGoal | undefined, now: number): boolean {
  if (!isCurrentRow(row)) return false;
  if (row.state !== "failed") return isOpenRow(row);
  return (goal !== undefined && isOpenRow(goal)) || now - (row.finishedAt ?? now) < RECENT_FAILURE_MS;
}

/** Each bot's current rows, the most pressing first and the newest first among equals. */
export function rowsByBot(view: OfficeWorkView): Map<string, BotRow[]> {
  const all: BotRow[] = [
    ...view.goals.flatMap((goal) => goal.rows.map((row) => ({ row, goal, status: rowStatus(row, view.now) }))),
    ...(view.singles ?? []).map((row) => ({ row, status: rowStatus(row, view.now) })),
  ];
  const byBot = new Map<string, BotRow[]>();
  for (const each of all) {
    if (!isPressing(each.row, each.goal, view.now)) continue;
    const rows = byBot.get(each.row.botId);
    if (rows) rows.push(each);
    else byBot.set(each.row.botId, [each]);
  }
  for (const rows of byBot.values()) {
    rows.sort((a, b) => PRESSING.indexOf(a.status) - PRESSING.indexOf(b.status) || (b.row.startedAt ?? 0) - (a.row.startedAt ?? 0));
  }
  return byBot;
}

function taskWork(rows: readonly BotRow[], now: number): TaskWork {
  const [top] = rows;
  const { row, goal } = top;
  return {
    ...top, kind: "task", more: rows.length - 1,
    holding: needsAttention(row, now) ? heldUpBy(row, goal?.rows ?? []).length : 0,
    answerable: row.state === "needs-you" || tryAgainAction(row, goal, row.task) !== undefined,
  };
}

function goalLine(goal: OfficeGoal): GoalLine {
  const step = currentStep(goal.plan)?.text;
  const root = goal.rows.find((row) => row.id === goal.id) ?? goal.rows[0];
  return {
    goal, ...goalProgress(goal), ...(step ? { step } : {}), ...(root ? { rowId: root.id } : {}),
    needsYou: goal.rows.filter((row) => row.state === "needs-you" && isCurrentRow(row)).length,
  };
}

function goalsWork(goals: readonly OfficeGoal[], others: number): GoalsWork {
  const lines = goals.map(goalLine);
  const first = new Set([...lines].sort((a, b) => Number(b.needsYou > 0) - Number(a.needsYou > 0)).slice(0, MAX_GOAL_LINES));
  const shown = lines.filter((line) => first.has(line));
  return { kind: "goals", lines: shown, total: goals.length, more: goals.length - shown.length + others };
}

/** What a bot's card shows: a Chief's open goals, any other bot's most pressing row, or nothing. */
export function botWork(bot: { id: string; chiefOfStaff?: boolean }, view: OfficeWorkView, rows: readonly BotRow[] = []): BotWork | undefined {
  const led = bot.chiefOfStaff ? view.goals.filter((goal) => goal.lead.botId === bot.id && isOpenRow(goal)) : [];
  if (led.length) {
    const roots = new Set(led.map((goal) => goal.id));
    return goalsWork(led, rows.filter(({ row }) => !roots.has(row.id)).length);
  }
  return rows.length ? taskWork(rows, view.now) : undefined;
}
