import type { OfficeGoal, OfficeWorkRow, WorkReview } from "../../../shared/office-work";
import { earlierAttempts } from "./task-details";

export type HistoryKind = "done" | "doneAgain" | "stopped" | "waiting" | "checking" | "approved" | "sentBack";

export interface HistoryEvent {
  kind: HistoryKind;
  rowId: string;
  at?: number;
  by?: WorkReview["by"];
  reason?: string;
}

function reviewEvent(row: OfficeWorkRow): HistoryEvent | undefined {
  const { review } = row;
  if (!review) return undefined;
  if (review.state === "sent-back" && row.replacedBy === undefined) return undefined;
  const kind = review.state === "sent-back" ? "sentBack" : review.state;
  return { kind, rowId: row.id, at: review.at, by: review.by, reason: review.reason };
}

export function reviewHistory(row: OfficeWorkRow, goal: OfficeGoal | undefined): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  for (const attempt of [...earlierAttempts(row, goal), row]) {
    if (attempt.state === "stopped") events.push({ kind: "stopped", rowId: attempt.id, at: attempt.finishedAt });
    if (attempt.state !== "done") continue;
    const finished = events.some((event) => event.kind === "done" || event.kind === "doneAgain");
    events.push({ kind: finished ? "doneAgain" : "done", rowId: attempt.id, at: attempt.finishedAt });
    const review = reviewEvent(attempt);
    if (review) events.push(review);
  }
  return events;
}
