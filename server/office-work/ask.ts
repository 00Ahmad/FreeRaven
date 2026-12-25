import type { AskQuestion } from "../../shared/ask-question.ts";
import type { OfficeAsk } from "../../shared/office-work.ts";
import { openPersonWait, outlivesTurn, overtakenQuestions, personWait, type PersonWait } from "../../shared/person-wait.ts";
import type { OptionCardData } from "../../shared/wire.ts";
import { redactSecretsInText } from "../redact.ts";
import type { Assignment } from "../runtime/types.ts";
import type { Message } from "../store.ts";

type AskingRow = Pick<Assignment, "assignee" | "status" | "question" | "cards" | "decide" | "createdAt">;
type OpenReason = Extract<OfficeAsk, { kind: "open" }>["why"];

export const ASK_TEXT_MAX = 2_000;

/** Everything a plain allow or deny is made of. Security invariant: a card holding anything else shows the person more
 * than this row can, so it is settled in its conversation. */
const PLAIN_APPROVAL: ReadonlySet<string> = new Set<keyof OptionCardData>([
  "title", "subtitle", "summaryCode", "summaryParams", "options", "requestType", "requestId", "tool", "held", "heldCode", "allowKey", "allowSession", "commandAllowlist",
]);
/** Notes that only say why the card was shown; any other warns about what allowing it does. */
const QUIET_NOTES: ReadonlySet<string> = new Set(["approval.held.native", "approval.held.undelivered", "approval.held.undeliveredFull"]);

function plainApproval(card: OptionCardData): boolean {
  const extra = Object.entries(card).some(([field, value]) => value !== undefined && value !== false && !PLAIN_APPROVAL.has(field));
  return !extra && card.requestType !== "question" && (!card.held || QUIET_NOTES.has(card.heldCode ?? ""));
}

function questionsOf(card: OptionCardData): AskQuestion[] {
  if (card.questionRequest?.questions.length) return card.questionRequest.questions;
  const question = card.subtitle || card.title;
  return question ? [{ question, options: card.options.map((label) => ({ label })), ...(card.fixedOptions && card.options.length ? { custom: false as const } : {}) }] : [];
}

/** The card's one question when a tap or a line of words settles it; undefined when only the card itself can. */
function loneQuestion(card: OptionCardData): AskQuestion | undefined {
  const [question, ...others] = questionsOf(card);
  if (!question || others.length || question.multiSelect || card.questionRequest?.declinable) return undefined;
  return question.options.length || question.custom !== false ? question : undefined;
}

/** An ACP permission without a kind of its own carries the tool's name as the card's title. */
const toolOf = (card: OptionCardData): string =>
  (!card.tool || card.tool === "tool") && card.title.startsWith("mcp__") ? card.title : card.tool ?? "";

const REASON: Record<PersonWait["kind"], OpenReason> = {
  approval: "review", review: "review", question: "question", password: "password", "sign-in": "sign-in", connect: "connect",
};

/** The newest open card this row's bot asked with while on this row. */
function openCard(row: AskingRow, path: readonly Message[]): { wait: PersonWait; card?: OptionCardData } | undefined {
  const { botId, destination } = row.assignee;
  const room = destination.groupId !== undefined;
  const overtaken = overtakenQuestions(path, room);
  const own = path.filter((message) => {
    if (message.at < row.createdAt || message.card?.stopped || (row.cards?.length && !row.cards.includes(message.id))) return false;
    const wait = personWait(message);
    const asker = wait?.botId ?? (room ? undefined : botId);
    return wait !== null && asker === botId && (row.status !== "needs_input" || outlivesTurn(wait));
  });
  const wait = openPersonWait(own, overtaken);
  return wait && { wait, card: own.find((message) => message.id === wait.messageId)?.card };
}

/** What the row waits on the person for, read from its own conversation's `path`. Security invariant: the only
 * conversation it names is the row's, and a card's secret, link or code is never part of it. */
export function officeAsk(row: AskingRow, path: readonly Message[], mayAnswer: (requestId: string) => boolean = () => true): OfficeAsk | undefined {
  const { botId, destination: { threadId } } = row.assignee;
  if (row.decide) return undefined;
  const clean = (text: string) => redactSecretsInText(text, botId);
  const clip = (text: string) => text.length > ASK_TEXT_MAX ? `${text.slice(0, ASK_TEXT_MAX)}…` : text;
  const open = openCard(row, path);
  if (!open) {
    return row.status === "needs_input" && row.question && !row.cards?.length ? { kind: "reply", threadId, text: clip(clean(row.question)) } : undefined;
  }
  const { wait, card } = open;
  const inConversation = (text: string): OfficeAsk => ({ kind: "open", threadId, text: clip(clean(text)), why: REASON[wait.kind] });
  const requestId = card?.requestId;
  if (!card || !requestId || !mayAnswer(requestId)) return inConversation(wait.label);
  if (wait.kind === "approval") {
    const text = clean(card.commandAllowlist?.command ?? (card.subtitle || card.title));
    return plainApproval(card) && text.length <= ASK_TEXT_MAX ? { kind: "approval", threadId, requestId, text, tool: toolOf(card) } : inConversation(text);
  }
  if (wait.kind !== "question" || card.accessRequest) return inConversation(wait.label);
  const question = loneQuestion(card);
  if (!question || question.question.length > ASK_TEXT_MAX) return inConversation(question?.question ?? wait.label);
  return { kind: "question", threadId, requestId, text: clean(question.question), options: question.options.map((option) => option.label), typed: question.custom !== false };
}
