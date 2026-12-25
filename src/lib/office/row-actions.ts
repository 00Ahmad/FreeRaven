import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import type { Action } from "@/state/store";
import { isOpenRow } from "./status";

type Place = Pick<OfficeWorkRow, "botId" | "threadId" | "groupId">;

/** A message to the bot in this row's own conversation. A room has several readers, so its messages are written there. */
export function messageAction(place: Place, text: string): Action | undefined {
  const words = text.trim();
  return words && !place.groupId ? { type: "send", botId: place.botId, threadId: place.threadId, text: words } : undefined;
}

export type StopRow = { via: "handoff"; path: string } | { via: "turn"; action: Action };

/** How this row is stopped alone: a hand-off through the conversation the goal began in, the goal's own turn as its chat
 * stops it. Undefined when only the conversation can. */
export function stopRow(row: OfficeWorkRow, goal: Pick<OfficeGoal, "id" | "threadId"> | undefined): StopRow | undefined {
  if (!isOpenRow(row) || row.groupId) return undefined;
  if (!goal || row.id === goal.id) return { via: "turn", action: { type: "interrupt", botId: row.botId, threadId: row.threadId } };
  if (row.threadId === goal.threadId) return undefined;
  return { via: "handoff", path: `/api/threads/${encodeURIComponent(goal.threadId)}/job/${encodeURIComponent(row.id)}/stop` };
}

/** Whoever handed the work out decides how it is done again, so asking for another try is a message to that bot. */
export function tryAgainAction(row: OfficeWorkRow, goal: Pick<OfficeGoal, "rows"> | undefined, words: string): Action | undefined {
  if (row.state !== "failed" || row.replacedBy) return undefined;
  const requester = row.parentId ? goal?.rows.find((each) => each.id === row.parentId) : row;
  return requester && messageAction(requester, words);
}
