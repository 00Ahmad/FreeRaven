/** Where one piece of handed-out work stands, in the order the Work page asks for attention: a question waits on the
 * person, a turn runs, it waits its turn or on teammates, it finished, it failed, or it was stopped. */
export type OfficeRowState = "needs-you" | "working" | "waiting" | "done" | "failed" | "stopped";

/** One step of an engine's own plan, as its checklist marked it. */
export interface OfficePlanStep {
  text: string;
  state: "done" | "doing" | "todo";
}

/** The newest plan the lead wrote in its own conversation during the goal; nothing new is stored for it. */
export interface OfficePlan {
  steps: OfficePlanStep[];
  done: number;
  total: number;
}

/** How far back a read of the office's finished work reaches. Finished work is kept for 30 days, so "all" ends there. */
export type OfficeRange = "today" | "week" | "all";
export const OFFICE_RANGES: readonly OfficeRange[] = ["today", "week", "all"];

/** What a row waits on the person for, taken from the open card itself.
 * - `question`: one question whose `options` answer in one tap; `typed` when the person's own words are accepted too.
 * - `approval`: a plain allow or deny.
 * - `reply`: a question asked in words; the answer is a message in that conversation.
 * - `open`: needs the conversation itself (a password, a sign-in, an app to connect, a proposal, several questions). */
export type OfficeAsk =
  | { kind: "question"; threadId: string; requestId: string; text: string; options: string[]; typed: boolean }
  | { kind: "approval"; threadId: string; requestId: string; text: string; tool: string }
  | { kind: "reply"; threadId: string; text: string }
  | { kind: "open"; threadId: string; text: string; why: "password" | "sign-in" | "connect" | "review" | "question" };

/** One thing a reviewer checked, as it marked it. */
export interface WorkReviewCheck {
  text: string;
  state: "pass" | "fail" | "todo";
}

/** A done row's check.
 * - `waiting`: done, and handed to the department's QA bot, which has not started on it.
 * - `checking`: the QA bot is on it.
 * - `approved`: the QA bot or the person approved it.
 * - `sent-back`: sent back to the bot that did it, with `reason`. The row doing the fix carries the same review while it
 *   is unfinished, and the sent-back row names it in `replacedBy`. */
export interface WorkReview {
  state: "waiting" | "checking" | "approved" | "sent-back";
  /** Who approved or sent it back; for `waiting` and `checking`, the QA bot it was handed to. */
  by?: { botId: string; name: string } | { person: true; name?: string };
  /** When it entered this state, on the server's clock. */
  at?: number;
  /** Why it was sent back, as the reviewer wrote it. */
  reason?: string;
  checks?: WorkReviewCheck[];
}

/** POST /api/work/review: the person's own verdict on one done row. `undo` takes back an approval only; `reason` is
 * required for `send-back`. Answers `{ ok: true, review }`, the row's review afterwards (absent once an undo leaves none). */
export interface WorkReviewRequest {
  rowId: string;
  action: "approve" | "undo" | "send-back";
  reason?: string;
}

/** One assignment of a goal's tree, described only when the reader may open its conversation. Every id a row names
 * (`parentId`, `handedBy`, `needs`, `replacedBy`) belongs to a row this reader is also given. */
export interface OfficeWorkRow {
  id: string;
  botId: string;
  botName: string;
  threadId: string;
  /** Set when the work runs in a room's conversation. */
  groupId?: string;
  /** The lead's row: its conversation's title, else the person's request. A hand-off's row: the request it was handed,
   * else its conversation's title. */
  task: string;
  state: OfficeRowState;
  /** The question waiting on the person, while it waits. */
  question?: string;
  /** What the bot said when it ended, clipped like a job's result. */
  result?: string;
  startedAt?: number;
  finishedAt?: number;
  /** The bot's department; "" is General. */
  department?: string;
  /** The row whose bot handed this one out. */
  parentId?: string;
  handedBy?: { botId: string; name: string };
  /** The whole request as it was handed over. */
  scope?: string;
  /** What the requester said must be true when it is finished. */
  doneWhen?: string;
  /** The newest plan the bot wrote while on this row. */
  plan?: OfficePlan;
  /** How many times this work was sent back to the same bot in the same conversation, this row included. */
  revisions?: number;
  /** Set on a failed or stopped row that was sent again, or on a done row sent back for a fix: the row that took its place. */
  replacedBy?: string;
  /** Where the check of a done row stands. Absent until it is checked: in a department with no QA bot it stays absent
   * until the person approves. Never set on a stopped row. */
  review?: WorkReview;
  /** When its turn last showed activity, on the server's clock. */
  lastActivityAt?: number;
  /** When it last moved, on the server's clock: an open row's last progress (a turn's activity, a hand-off, a teammate's
   * report, a question), a finished row's end. How long it has been stuck is `now - stateSince`. */
  stateSince?: number;
  /** Files its turn changed. */
  files?: string[];
  /** Rows of this goal it was handed over to wait for. */
  needs?: string[];
  /** Rows it waits for that the reader may not open: counted, never described. */
  hiddenNeeds?: number;
  /** While it waits on the person. */
  ask?: OfficeAsk;
}

/** What a person asked for in one conversation with a lead, and every hand-off made for it: requests open now or finished
 * in the range read. A follow-up or another try joins the goal its conversation already has. */
export interface OfficeGoal {
  /** The first request's assignment id, which is also the lead row's. */
  id: string;
  /** The lead conversation's title, else the person's request. */
  title: string;
  lead: { botId: string; name: string };
  /** The lead's conversation, where the requests were made. */
  threadId: string;
  groupId?: string;
  startedAt: number;
  finishedAt?: number;
  state: OfficeRowState;
  /** Rows the reader can open, per state. */
  counts: Record<OfficeRowState, number>;
  plan?: OfficePlan;
  /** Oldest first; only rows in conversations the reader may open. */
  rows: OfficeWorkRow[];
  /** Rows in conversations the reader may not open: counted, never described. */
  hidden: number;
  /** The departments of the rows the reader can open, the lead's first; "" is General. */
  departments?: string[];
  /** Row ids from the lead's row down to the first one the goal is stuck on: one waiting on the person, one that failed
   * and was not sent again, or one waiting while nothing it waits for runs. Only rows in `rows`; absent once the goal
   * ended or while everything still moves. */
  blocking?: string[];
  /** Set when the goal is one run of a workflow. */
  workflow?: OfficeWorkflowLink;
}

/** The workflow run a goal is, to open its canvas at that run. */
export interface OfficeWorkflowLink {
  id: string;
  name: string;
  runId: string;
}

/** GET /api/work?range=today|week|all (today when absent): what the office is working on, as this reader may see it.
 * Goals newest first. */
export interface OfficeWorkView {
  /** The server's clock, for the age of each goal. */
  now: number;
  goals: OfficeGoal[];
  /** Finished requests one bot did alone, the newest per conversation, newest first. */
  singles?: OfficeWorkRow[];
  /** Goals in this range beyond the ones listed. */
  moreGoals?: number;
}

/** The order the Work page lists states in. */
export const OFFICE_ROW_STATES: readonly OfficeRowState[] = ["needs-you", "working", "waiting", "failed", "done", "stopped"];

/** GET /api/team-map's `tasks`: what a bot is on now. Security invariant: listed only for a reader who may open that
 * conversation, so everyone else's map is ids, relationships, labels and timestamps alone. */
export interface TeamMapTask {
  botId: string;
  threadId: string;
  /** The conversation's title. */
  task: string;
  /** How far the conversation's newest plan is, when it has one. */
  plan?: { done: number; total: number };
}
