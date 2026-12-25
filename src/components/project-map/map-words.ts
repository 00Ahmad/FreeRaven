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

export const listOf = (rows: readonly OfficeWorkRow[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(rows.map((row) => row.task));

const named = (title: string, rows: readonly OfficeWorkRow[]) => rows.length > 0 && `${title}: ${listOf(rows)}`;
const sentences = (parts: ReadonlyArray<string | false | undefined>): string => parts.filter(Boolean).map((part) => `${part}.`).join(" ");

export function describeGoal({ goal, lead, live }: GoalMapNode): string {
  return sentences([lead && named(t("office.handedTo"), rowRelations(lead, goal, live).handedTo), hiddenLine(goal.hidden)]);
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
