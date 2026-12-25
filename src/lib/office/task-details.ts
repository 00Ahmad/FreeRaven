import type { OfficeGoal, OfficePlan, OfficeWorkRow, OfficeWorkView } from "../../../shared/office-work";
import { answerAction } from "./answer";
import { neededBy } from "./dependencies";
import { isLeadRow, liveRows, resolveRow } from "./project-map-rows";
import { isCurrentRow, isOpenRow } from "./status";
import { workPlan } from "./work-progress";

export interface RowRelations {
  handedTo: OfficeWorkRow[];
  needsFirst: OfficeWorkRow[];
  neededBy: OfficeWorkRow[];
}

export function rowRelations(row: OfficeWorkRow, goal: OfficeGoal | undefined, live: readonly OfficeWorkRow[] = goal ? liveRows(goal) : []): RowRelations {
  const needs = new Set(goal && resolveRow(row, goal).needs);
  return {
    handedTo: live.filter((each) => each.parentId === row.id && each.id !== row.id),
    needsFirst: live.filter((each) => needs.has(each.id)),
    neededBy: neededBy(row, live),
  };
}

export const alsoHas = (row: OfficeWorkRow, view: OfficeWorkView): OfficeWorkRow[] =>
  view.goals.flatMap((goal) => goal.rows).filter((each) => each.botId === row.botId && each.id !== row.id && isOpenRow(each) && isCurrentRow(each));

export const rowPlan = (row: OfficeWorkRow, goal: OfficeGoal | undefined): OfficePlan | undefined =>
  workPlan(row.state, row.plan ?? (goal && isLeadRow(row, goal) ? goal.plan : undefined));

export function earlierAttempts(row: OfficeWorkRow, goal: OfficeGoal | undefined): OfficeWorkRow[] {
  if (!goal || isLeadRow(row, goal)) return [];
  const replaced = new Set([row.id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const each of goal.rows) {
      if (each.replacedBy !== undefined && replaced.has(each.replacedBy) && !replaced.has(each.id)) { replaced.add(each.id); grew = true; }
    }
  }
  const place = goal.rows.findIndex((each) => each.id === row.id);
  return goal.rows.filter((each, index) => each.id !== row.id && !isLeadRow(each, goal) &&
    (replaced.has(each.id) || (index < place && each.botId === row.botId && each.threadId === row.threadId)));
}

export const takesTypedAnswer = (row: OfficeWorkRow): boolean =>
  row.state === "needs-you" && row.ask !== undefined && answerAction(row.ask, row, { kind: "typed", text: "?" }) !== undefined;
