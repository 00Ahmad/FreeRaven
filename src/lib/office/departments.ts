import type { OfficeGoal, OfficeWorkRow, OfficeWorkView } from "../../../shared/office-work";
import { isCurrentRow, isOpenRow } from "./status";

export interface DepartmentSummary {
  key: string;
  name: string;
  bots: number;
  /** Open goals with work in this department. */
  goals: number;
  needsYou: number;
}

export const rowDepartment = (row: Pick<OfficeWorkRow, "department">): string => row.department ?? "";

export function goalDepartments(goal: OfficeGoal): string[] {
  return goal.departments ?? [...new Set(goal.rows.map(rowDepartment))];
}

export const inDepartment = (row: Pick<OfficeWorkRow, "department">, department: string | null): boolean =>
  department === null || rowDepartment(row) === department;

export const goalsIn = (view: OfficeWorkView | null, department: string | null): OfficeGoal[] =>
  view?.goals.filter((goal) => department === null || goalDepartments(goal).includes(department)) ?? [];

export const singlesIn = (view: OfficeWorkView | null, department: string | null): OfficeWorkRow[] =>
  view?.singles?.filter((row) => inDepartment(row, department)) ?? [];

/** The person's pick while that department exists; an office with one department in use opens on it. */
export function shownDepartment(choice: string | null | undefined, sections: ReadonlyArray<{ key: string; bots: number }>): string | null {
  if (typeof choice === "string" && sections.some((section) => section.key === choice)) return choice;
  if (choice === null) return null;
  const used = sections.filter((section) => section.bots > 0);
  return used.length === 1 ? used[0]!.key : null;
}

const waitsOnPerson = (row: OfficeWorkRow, department: string): boolean =>
  row.state === "needs-you" && isCurrentRow(row) && rowDepartment(row) === department;

export function departmentSummaries(sections: ReadonlyArray<{ key: string; name: string; bots: number }>, view: OfficeWorkView | null): DepartmentSummary[] {
  return sections.map((section) => ({
    ...section,
    goals: goalsIn(view, section.key).filter((goal) => isOpenRow(goal)).length,
    needsYou: view?.goals.reduce((count, goal) => count + goal.rows.filter((row) => waitsOnPerson(row, section.key)).length, 0) ?? 0,
  }));
}

export function findRow(view: OfficeWorkView | null, id: string | null): { row: OfficeWorkRow; goal?: OfficeGoal } | undefined {
  if (!view || id === null) return undefined;
  for (const goal of view.goals) {
    const row = goal.rows.find((each) => each.id === id);
    if (row) return { row, goal };
  }
  const single = view.singles?.find((each) => each.id === id);
  return single ? { row: single } : undefined;
}

/** The tasks before and after one in its goal, or among the lone requests, leaving out tries that were replaced. */
export function rowNeighbours(view: OfficeWorkView | null, id: string | null): { previous?: string; next?: string } {
  const found = findRow(view, id);
  if (!found) return {};
  const rows = (found.goal?.rows ?? view?.singles ?? []).filter((each) => isCurrentRow(each) || each.id === id);
  const at = rows.findIndex((each) => each.id === id);
  const previous = rows[at - 1]?.id, next = rows[at + 1]?.id;
  return { ...(previous ? { previous } : {}), ...(next ? { next } : {}) };
}
