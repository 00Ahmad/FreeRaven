import type { TeamMapBotHealth, TeamMapSinceLooked } from "../shared/team-map.ts";
import type { BotRecord } from "./store.ts";
import type { Assignment } from "./runtime/types.ts";
import { lastActiveAt, mapState } from "./team-map-states.ts";

export interface TeamMapHealthInput {
  bots: ReadonlyArray<Pick<BotRecord, "id" | "activity" | "busy" | "tasks">>;
  /** The coordinator's rows open or ended since the earliest of `from` and `since`. */
  rows: readonly Assignment[];
  /** Where the range read begins. */
  from: number;
  since?: number;
  /** Security invariant: a bot's last-active time is taken only from conversations this passes. */
  open(threadId: string): boolean;
  stateSince(botId: string): number | undefined;
  /** The bot's activity in the row's conversation, for a running row that waits on the person. */
  activityOf(row: Assignment): string | undefined;
}

const endedSince = (row: Assignment, at: number) => row.finishedAt !== undefined && row.finishedAt >= at;
const waitsOnYou = (row: Assignment, activityOf: TeamMapHealthInput["activityOf"]) =>
  row.status === "needs_input" || (row.status === "running" && activityOf(row) === "waiting-on-you");

export function teamMapHealth(input: TeamMapHealthInput): { bots: TeamMapBotHealth[]; sinceLooked?: TeamMapSinceLooked } {
  const mapped = new Set(input.bots.map((bot) => bot.id));
  const failed = new Map<string, number>();
  const looked = { finished: 0, failed: 0, needYou: 0 };
  for (const row of input.rows) {
    const { botId } = row.assignee;
    if (!mapped.has(botId)) continue;
    if (row.status === "failed" && endedSince(row, input.from)) failed.set(botId, (failed.get(botId) ?? 0) + 1);
    if (input.since === undefined) continue;
    if (row.status === "completed" && endedSince(row, input.since)) looked.finished += 1;
    else if (row.status === "failed" && endedSince(row, input.since)) looked.failed += 1;
    else if (row.lastActivityAt >= input.since && waitsOnYou(row, input.activityOf)) looked.needYou += 1;
  }
  const bots = input.bots.map((bot): TeamMapBotHealth => {
    const stateSince = input.stateSince(bot.id);
    const active = lastActiveAt(bot, input.open);
    return {
      botId: bot.id, state: mapState(bot), ...(stateSince !== undefined ? { stateSince } : {}),
      ...(active !== undefined ? { lastActiveAt: active } : {}), failed: failed.get(bot.id) ?? 0,
    };
  });
  return { bots, ...(input.since !== undefined ? { sinceLooked: { since: input.since, ...looked } } : {}) };
}
