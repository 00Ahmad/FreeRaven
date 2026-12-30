import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { goalDepartments, inDepartment } from "./departments";
import { departmentName } from "./work-departments";
import { isCurrentRow, isOpenRow, needsAttention, rowStatus, type RowStatus } from "./status";
import { goalCompletion, type Progress } from "./work-progress";

export const STATUS_ORDER: readonly RowStatus[] = ["needs-you", "failed", "quiet", "working", "waiting", "done", "stopped"];

export interface FinishedCounts {
  done: number;
  stopped: number;
  sentAgain: number;
}

export interface GoalRows {
  live: OfficeWorkRow[];
  finished: OfficeWorkRow[];
  finishedCounts: FinishedCounts;
  statuses: Array<{ status: RowStatus; count: number }>;
  elsewhere: number;
}

function headingSpeaksForLead(goal: OfficeGoal, row: OfficeWorkRow): boolean {
  if (row.id !== goal.id) return false;
  const handedOut = goal.rows.filter((each) => each.id !== goal.id);
  return row.state === "waiting" ? handedOut.some(isOpenRow) : row.state === "done" && handedOut.length > 0;
}

export const listedRows = (goal: OfficeGoal, department: string | null): OfficeWorkRow[] =>
  goal.rows.filter((row) => inDepartment(row, department) && !headingSpeaksForLead(goal, row));

export function goalTasks(goal: OfficeGoal): OfficeWorkRow[] {
  const current = goal.rows.filter(isCurrentRow);
  const handedOut = current.filter((row) => row.id !== goal.id);
  return handedOut.length ? handedOut : current;
}

export const tasksDone = (rows: readonly OfficeWorkRow[]): Progress =>
  ({ done: rows.filter((row) => row.state === "done").length, total: rows.length });

export const goalProgress = (goal: OfficeGoal): Progress => goalCompletion(goal, tasksDone(goalTasks(goal)));

export const leadDepartment = (goal: OfficeGoal): string => goalDepartments(goal)[0] ?? "";
export const isSharedGoal = (goal: OfficeGoal): boolean => goalDepartments(goal).length > 1;

const isLive = (row: OfficeWorkRow, now: number): boolean => isCurrentRow(row) && (isOpenRow(row) || needsAttention(row, now));

export type KeepRow = (row: OfficeWorkRow, goal?: OfficeGoal) => boolean;

export const KEEP_ALL: KeepRow = () => true;

export function goalRows(goal: OfficeGoal, department: string | null, now: number, keep: KeepRow = KEEP_ALL): GoalRows {
  const listed = listedRows(goal, department).filter((row) => keep(row, goal));
  const rank = (row: OfficeWorkRow) => STATUS_ORDER.indexOf(rowStatus(row, now));
  const finished = listed.filter((row) => !isLive(row, now));
  const current = listed.filter(isCurrentRow);
  const latest = finished.filter(isCurrentRow);
  return {
    live: listed.filter((row) => isLive(row, now)).sort((a, b) => rank(a) - rank(b)),
    finished: finished.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)),
    finishedCounts: {
      done: latest.filter((row) => row.state === "done").length,
      stopped: latest.filter((row) => row.state === "stopped").length,
      sentAgain: finished.length - latest.length,
    },
    statuses: STATUS_ORDER.flatMap((status) => {
      const count = current.filter((row) => rowStatus(row, now) === status).length;
      return count ? [{ status, count }] : [];
    }),
    elsewhere: listedRows(goal, null).filter((row) => isCurrentRow(row) && !inDepartment(row, department)).length,
  };
}

export function goalsByDepartment(goals: readonly OfficeGoal[], departments: ReadonlyArray<{ key: string; name: string }>): Array<{ key: string; name: string; goals: OfficeGoal[] }> {
  const known = new Set(departments.map((each) => each.key));
  const others = [...new Set(goals.map(leadDepartment))].filter((key) => !known.has(key)).map((key) => ({ key, name: departmentName(key, departments) }));
  return [...departments, ...others].flatMap(({ key, name }) => {
    const led = goals.filter((goal) => leadDepartment(goal) === key);
    return led.length ? [{ key, name, goals: led }] : [];
  });
}
