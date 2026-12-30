import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { intlLocale, t } from "@/lib/i18n";
import type { FinishedMapNode, GoalMapNode, TaskMapNode } from "@/lib/office/project-map-layout";
import { isOpenRow } from "@/lib/office/status";
import { rowRelations } from "@/lib/office/task-details";
import { goalProgress } from "@/lib/office/work-list";
import { workProgress } from "@/lib/office/work-progress";
import { countOf } from "../office/office-words";
import { timeLine } from "../work/row-line";

export const fileName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

export const goalSteps = (goal: OfficeGoal): string =>
  t(goal.plan && goal.plan.total > 0 ? "office.stepsLong" : "office.tasksDone", { ...goalProgress(goal) });

export function taskSteps(row: OfficeWorkRow, now: number): string {
  const progress = workProgress(row.state, row.plan);
  if (progress) return t("office.stepsLong", { ...progress });
  return (isOpenRow(row) || row.finishedAt === undefined ? undefined : timeLine(row, now)) ?? t("office.noSteps");
}

export const hiddenLine = (hidden: number): string | undefined =>
  hidden > 0 ? hidden === 1 ? t("work.hiddenOne") : t("work.hidden", { count: hidden }) : undefined;

export function finishedLine({ done, stopped }: Pick<FinishedMapNode, "done" | "stopped">): string {
  return [done > 0 && t("office.doneCount", { count: done }), stopped > 0 && t("office.stoppedCount", { count: stopped })].filter(Boolean).join(", ");
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long a row has been stuck where it is, when the server says since when. */
export function stuckLine(row: OfficeWorkRow, now: number): string {
  if (row.stateSince === undefined) return t("office.stuck");
  const since = Math.max(0, now - row.stateSince);
  if (since < HOUR) return t("office.stuckMinutes", { count: Math.max(1, Math.floor(since / MINUTE)) });
  if (since < DAY) return t("office.stuckHours", { count: Math.floor(since / HOUR) });
  return t("office.stuckDays", { count: Math.floor(since / DAY) });
}

export const alsoInLine = (names: readonly string[]): string =>
  t("office.alsoIn", { names: new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(names) });

export const listOf = (rows: readonly OfficeWorkRow[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(rows.map((row) => row.task));

const named = (title: string, rows: readonly OfficeWorkRow[]) => rows.length > 0 && `${title}: ${listOf(rows)}`;
const sentences = (parts: ReadonlyArray<string | false | undefined>): string => parts.filter(Boolean).map((part) => `${part}.`).join(" ");

export function describeGoal({ goal, lead, live, alsoIn, blocked }: GoalMapNode): string {
  return sentences([
    blocked && t("office.blocked"), lead && named(t("office.handedTo"), rowRelations(lead, goal, live).handedTo), hiddenLine(goal.hidden),
    alsoIn.length > 0 && alsoInLine(alsoIn),
  ]);
}

export function describeTask({ row, live, goal, holding }: TaskMapNode): string {
  const { needsFirst, neededBy, handedTo } = rowRelations(row, goal, live);
  const hiddenNeeds = hiddenLine(row.hiddenNeeds ?? 0);
  return sentences([
    row.handedBy && t("office.handedOverBy", { name: row.handedBy.name }),
    named(t("office.needsFirstTitle"), needsFirst), named(t("office.neededBy"), neededBy), named(t("office.handedTo"), handedTo),
    holding > 0 && countOf("holding", holding), hiddenNeeds && `${t("office.needsFirstTitle")}: ${hiddenNeeds}`,
  ]);
}
