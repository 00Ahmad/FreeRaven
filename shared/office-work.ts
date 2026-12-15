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

/** One assignment of a goal's tree, described only when the reader may open its conversation. */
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
}

/** One person's request and every hand-off made under it: a root assignment open now or finished in the last day. */
export interface OfficeGoal {
  /** The root assignment's id. */
  id: string;
  /** The lead conversation's title, else the person's request. */
  title: string;
  lead: { botId: string; name: string };
  /** The lead's conversation, where the request was made. */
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
}

/** GET /api/work: what the office is working on, as this reader may see it. Goals newest first. */
export interface OfficeWorkView {
  /** The server's clock, for the age of each goal. */
  now: number;
  goals: OfficeGoal[];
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
