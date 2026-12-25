import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { isCurrentRow, rowStatus, type RowStatus } from "./status";
import { listedRows, STATUS_ORDER } from "./work-list";

export type BoardColumnId = "attention" | "working" | "waiting" | "finished";

export interface BoardCard {
  row: OfficeWorkRow;
  goal?: OfficeGoal;
}

const COLUMN_OF: Record<RowStatus, BoardColumnId> = {
  "needs-you": "attention", failed: "attention", quiet: "attention", working: "working", waiting: "waiting", done: "finished", stopped: "finished",
};
const COLUMNS: readonly BoardColumnId[] = ["attention", "working", "waiting", "finished"];

const cardTime = ({ row, goal }: BoardCard): number => row.finishedAt ?? row.startedAt ?? goal?.startedAt ?? 0;

export function boardColumns(goals: readonly OfficeGoal[], singles: readonly OfficeWorkRow[], department: string | null, now: number): Array<{ id: BoardColumnId; cards: BoardCard[] }> {
  const cards: BoardCard[] = [
    ...goals.flatMap((goal) => listedRows(goal, department).map((row) => ({ row, goal }))),
    ...singles.map((row) => ({ row })),
  ].filter(({ row }) => isCurrentRow(row));
  const pressing = ({ row }: BoardCard) => {
    const status = rowStatus(row, now);
    return COLUMN_OF[status] === "attention" ? STATUS_ORDER.indexOf(status) : 0;
  };
  cards.sort((a, b) => pressing(a) - pressing(b) || cardTime(b) - cardTime(a));
  return COLUMNS.map((id) => ({ id, cards: cards.filter(({ row }) => COLUMN_OF[rowStatus(row, now)] === id) }));
}
