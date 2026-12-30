import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { isQaBot } from "../../../shared/qa-bot";
import { isCurrentRow, rowStatus, type RowStatus } from "./status";
import { earlierAttempts } from "./task-details";
import { KEEP_ALL, listedRows, STATUS_ORDER, type KeepRow } from "./work-list";

export type BoardColumnId = "todo" | "progress" | "done" | "qa" | "approved";

export interface BoardCard {
  row: OfficeWorkRow;
  goal?: OfficeGoal;
}

export const BOARD_COLUMNS: readonly BoardColumnId[] = ["todo", "progress", "done", "qa", "approved"];

const OPEN_COLUMN: Record<Exclude<RowStatus, "done" | "stopped">, BoardColumnId> = {
  waiting: "todo", working: "progress", quiet: "progress", "needs-you": "progress", failed: "progress",
};

export type FinishedStage = Extract<BoardColumnId, "done" | "qa" | "approved">;

/** Where finished work stands, for the Board columns and the find chips alike: undefined while the work is still open.
 * Work waiting for a QA bot is done until the bot starts checking it. */
export function finishedStage(row: Pick<OfficeWorkRow, "state" | "review">): FinishedStage | undefined {
  if (row.state === "stopped") return "done";
  if (row.state !== "done") return undefined;
  if (row.review?.state === "approved") return "approved";
  return row.review?.state === "checking" ? "qa" : "done";
}

export function boardColumnOf(row: OfficeWorkRow, now: number): BoardColumnId {
  const stage = finishedStage(row);
  if (stage) return stage;
  const status = rowStatus(row, now);
  return status === "done" || status === "stopped" ? "done" : OPEN_COLUMN[status];
}

const reviewedAt = ({ row }: BoardCard): number => row.review?.at ?? row.finishedAt ?? 0;
const cardTime = ({ row, goal }: BoardCard): number => row.finishedAt ?? row.startedAt ?? goal?.startedAt ?? 0;

export function boardColumns(goals: readonly OfficeGoal[], singles: readonly OfficeWorkRow[], department: string | null, now: number, keep: KeepRow = KEEP_ALL): Array<{ id: BoardColumnId; cards: BoardCard[] }> {
  const cards: BoardCard[] = [
    ...goals.flatMap((goal) => listedRows(goal, department).map((row) => ({ row, goal }))),
    ...singles.map((row): BoardCard => ({ row })),
  ].filter(({ row, goal }) => isCurrentRow(row) && keep(row, goal));
  const pressing = ({ row }: BoardCard) => {
    const status = rowStatus(row, now);
    return status === "needs-you" || status === "failed" || status === "quiet" ? STATUS_ORDER.indexOf(status) : STATUS_ORDER.length;
  };
  const order = (id: BoardColumnId) => (a: BoardCard, b: BoardCard) =>
    id === "qa" || id === "approved" ? reviewedAt(b) - reviewedAt(a) : pressing(a) - pressing(b) || cardTime(b) - cardTime(a);
  return BOARD_COLUMNS.map((id) => ({ id, cards: cards.filter(({ row }) => boardColumnOf(row, now) === id).sort(order(id)) }));
}

/** "9 of 16 approved": stopped work is never reviewed, so it counts for neither. */
export function approvedTally(columns: ReadonlyArray<{ id: BoardColumnId; cards: readonly BoardCard[] }>): { approved: number; total: number } {
  const counted = columns.flatMap(({ cards }) => cards).filter(({ row }) => row.state !== "stopped");
  return { approved: counted.filter(({ row }) => row.review?.state === "approved").length, total: counted.length };
}

/** A row the person may approve from the board: done, and not handed to a QA bot. */
export const approvableHere = (row: OfficeWorkRow): boolean => row.state === "done" && row.review === undefined;

/** How many times this work was sent back, counting the fix the row is on. */
export function fixCount(row: OfficeWorkRow, goal: OfficeGoal | undefined): number {
  return Math.max(1, earlierAttempts(row, goal).filter((attempt) => attempt.review?.state === "sent-back").length);
}

/** Whether the department on screen, or any department when none is picked, has a bot whose role or name says QA. */
export function teamHasQa(sections: ReadonlyArray<{ key: string; chiefs: ReadonlyArray<{ name: string; title?: string }>; members: ReadonlyArray<{ name: string; title?: string }> }>, department: string | null): boolean {
  return sections.some((section) => (department === null || section.key === department) && [...section.chiefs, ...section.members].some((bot) => isQaBot(bot)));
}
