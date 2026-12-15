import { OFFICE_ROW_STATES, type OfficeGoal, type OfficeRowState, type OfficeWorkRow } from "../../shared/office-work";

export type WorkSectionId = "needs-you" | "working" | "waiting" | "failed" | "done";
export type WorkRowAction = "answer" | "result" | "open";

const SECTION_OF: Record<OfficeRowState, WorkSectionId> = {
  "needs-you": "needs-you", working: "working", waiting: "waiting", failed: "failed", done: "done", stopped: "done",
};
const SECTIONS: readonly WorkSectionId[] = ["needs-you", "working", "waiting", "failed", "done"];

export function workSections(rows: readonly OfficeWorkRow[]): Array<{ id: WorkSectionId; rows: OfficeWorkRow[] }> {
  return SECTIONS.flatMap((id) => {
    const inSection = rows.filter((row) => SECTION_OF[row.state] === id);
    return inSection.length ? [{ id, rows: inSection }] : [];
  });
}

export function goalProgress(goal: Pick<OfficeGoal, "plan" | "rows">): { done: number; total: number } {
  if (goal.plan && goal.plan.total > 0) return { done: goal.plan.done, total: goal.plan.total };
  return { done: goal.rows.filter((row) => row.state === "done").length, total: goal.rows.length };
}

export const progressShare = ({ done, total }: { done: number; total: number }): number => total > 0 ? Math.min(1, done / total) : 0;

export function goalChips(counts: Record<OfficeRowState, number>): Array<{ state: OfficeRowState; count: number }> {
  return OFFICE_ROW_STATES.flatMap((state) => counts[state] > 0 ? [{ state, count: counts[state] }] : []);
}

export function workRowAction(row: Pick<OfficeWorkRow, "state" | "result">): WorkRowAction {
  if (row.state === "needs-you") return "answer";
  return row.state === "done" && row.result ? "result" : "open";
}

export function workRowDetail(row: Pick<OfficeWorkRow, "state" | "question" | "result">): string | undefined {
  if (row.state === "needs-you") return row.question;
  return row.state === "done" || row.state === "failed" || row.state === "stopped" ? row.result : undefined;
}

