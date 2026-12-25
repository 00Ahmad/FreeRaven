import type { OfficeAsk, OfficeWorkRow } from "../../../shared/office-work";
import type { Action } from "@/state/store";
import { messageAction } from "./row-actions";

export type AskReply = { kind: "option"; text: string } | { kind: "typed"; text: string } | { kind: "allow" } | { kind: "deny" };

/** The app's own action for an answer given outside the conversation, or undefined when that ask can't take it. The
 * request is named by the server's ids, so it works for a conversation this window never opened. */
export function answerAction(ask: OfficeAsk, row: Pick<OfficeWorkRow, "botId" | "threadId" | "groupId">, reply: AskReply, onError?: (message: string) => void): Action | undefined {
  if (ask.kind === "approval") {
    if (reply.kind !== "allow" && reply.kind !== "deny") return undefined;
    return { type: "decideRequest", threadId: ask.threadId, requestId: ask.requestId, behavior: reply.kind, onError };
  }
  if (reply.kind !== "option" && reply.kind !== "typed") return undefined;
  const text = reply.text.trim();
  if (!text) return undefined;
  if (ask.kind === "question") {
    if (reply.kind === "typed" ? !ask.typed : !ask.options.includes(reply.text)) return undefined;
    return { type: "decideRequest", threadId: ask.threadId, requestId: ask.requestId, behavior: "answer", message: text, onError };
  }
  return ask.kind === "reply" && reply.kind === "typed" ? messageAction({ ...row, threadId: ask.threadId }, text) : undefined;
}
