import type { OfficeWorkRow } from "../../shared/office-work";

export type WorkRowAction = "answer" | "result" | "open";

export const progressShare = ({ done, total }: { done: number; total: number }): number => total > 0 ? Math.min(1, done / total) : 0;

export function workRowAction(row: Pick<OfficeWorkRow, "state" | "result">): WorkRowAction {
  if (row.state === "needs-you") return "answer";
  return row.state === "done" && row.result ? "result" : "open";
}
