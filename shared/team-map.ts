import type { OfficeRange, TeamMapTask } from "./office-work.ts";
import type { BotActivity } from "./wire.ts";

/** At most this many two-bot chats are sent, newest first; `moreCollaborations` counts the rest. */
export const COLLABORATIONS_SHOWN = 40;
/** With `past=1`, the most two-bot chats of any age sent. */
export const PAST_COLLABORATIONS_SHOWN = 200;

/** A two-bot chat between bots the reader sees, by when it last had a message. */
export interface TeamMapCollaboration {
  groupId: string;
  botIds: [string, string];
  lastAt: number;
}

/** One live hand-off, as `queued` and `running` list them: one entry per assignment. */
export interface TeamMapHandoff {
  sourceBotId: string;
  targetBotId: string;
  threadId?: string;
  groupId?: string;
  reason?: string;
}

/** The live hand-offs from one bot to another: A→B and B→A are separate lines. */
export interface TeamMapLine {
  sourceBotId: string;
  targetBotId: string;
  /** Hand-offs on this line whose turn runs now. */
  running: number;
  /** Hand-offs on this line waiting their turn. */
  queued: number;
  /** The conversation of the oldest running one, else the oldest queued one, when the reader may open it. */
  threadId?: string;
}

/** How one bot on the map is doing.
 * - `state`: as its card shows it, with `dead` (its engine stopped) and `no-signal` (nothing heard from a turn that should
 *   be running) kept apart; `idle` when it is on nothing.
 * - `stateSince`: when it entered that state, on the server's clock; absent when it has been so since before the server
 *   started and nothing says when.
 * - `lastActiveAt`: the newest message in any of its conversations the reader may open.
 * - `failed`: its runs that failed in the range read, counted in every conversation and described in none. */
export interface TeamMapBotHealth {
  botId: string;
  state: BotActivity;
  stateSince?: number;
  lastActiveAt?: number;
  failed: number;
}

/** What changed on the map's bots since `since`, the time the reader passed: runs finished and failed since then, and
 * work that came to wait on the person since then and still does. Counted in every conversation, described in none. */
export interface TeamMapSinceLooked {
  /** The time asked for, moved up to 30 days ago when older. */
  since: number;
  finished: number;
  failed: number;
  needYou: number;
}

/** GET /api/team-map?range=today|week|all&past=1&since=<epoch ms>: the bots this reader sees and how they work together.
 * `range` is `all` (30 days) when absent and bounds `collaborations` and each bot's `failed`; `past=1` asks for the two-bot
 * chats of any age instead; `since` asks for `sinceLooked`. Security invariant: prompts and replies never leave their
 * transcripts, and a conversation's title or id is given only to a reader who may open it. */
export interface TeamMapView {
  range: OfficeRange;
  collaborations: TeamMapCollaboration[];
  /** Two-bot chats in the range, or of any age with `past=1`, beyond the ones sent. */
  moreCollaborations?: number;
  queued: TeamMapHandoff[];
  running: TeamMapHandoff[];
  /** The live hand-offs per direction, the busiest first. */
  lines: TeamMapLine[];
  /** One per bot on the map. */
  bots: TeamMapBotHealth[];
  sinceLooked?: TeamMapSinceLooked;
  tasks: TeamMapTask[];
}
