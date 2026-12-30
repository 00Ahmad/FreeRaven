import { describe, expect, it } from "vitest";

import type { Assignment } from "./runtime/types.ts";
import type { BotRecord } from "./store.ts";
import { teamMapHealth, type TeamMapHealthInput } from "./team-map-health.ts";

const row = (id: string, botId: string, fields: Partial<Assignment>) => ({
  id, assignee: { botId, destination: { threadId: `t-${id}` } }, status: "running", createdAt: 0, lastActivityAt: 0, ...fields,
} as unknown as Assignment);

function health(fields: Partial<TeamMapHealthInput>) {
  return teamMapHealth({
    bots: [{ id: "a", activity: "idle", busy: false, tasks: [] }, { id: "b", activity: "dead", busy: false, tasks: [] }] as unknown as BotRecord[],
    rows: [], from: 100, open: () => true, stateSince: () => undefined, activityOf: () => undefined, ...fields,
  });
}

describe("teamMapHealth", () => {
  it("counts each bot's failures that ended in the range, and none of a bot off the map", () => {
    const { bots, sinceLooked } = health({
      rows: [
        row("1", "a", { status: "failed", finishedAt: 150 }), row("2", "a", { status: "failed", finishedAt: 50 }),
        row("3", "b", { status: "failed", finishedAt: 100 }), row("4", "off", { status: "failed", finishedAt: 150 }),
        row("5", "a", { status: "completed", finishedAt: 150 }),
      ],
    });
    expect(bots.map((bot) => [bot.botId, bot.failed])).toEqual([["a", 1], ["b", 1]]);
    expect(sinceLooked).toBeUndefined();
  });

  it("gives the state, since when, and the last-active time from open conversations", () => {
    const { bots } = health({
      bots: [{ id: "a", activity: "no-signal", tasks: [{ threadId: "x", createdAt: 1, updatedAt: 70 }, { threadId: "y", createdAt: 1, updatedAt: 90 }] }] as unknown as BotRecord[],
      open: (threadId) => threadId === "x", stateSince: () => 60,
    });
    expect(bots).toEqual([{ botId: "a", state: "no-signal", stateSince: 60, lastActiveAt: 70, failed: 0 }]);
  });

  it("counts since the reader looked: finished, failed, and work that came to wait on the person and still does", () => {
    const { sinceLooked } = health({
      since: 500,
      rows: [
        row("done", "a", { status: "completed", finishedAt: 600 }), row("done-before", "a", { status: "completed", finishedAt: 400 }),
        row("failed", "b", { status: "failed", finishedAt: 500 }),
        row("asks", "a", { status: "needs_input", lastActivityAt: 700 }), row("asked-before", "a", { status: "needs_input", lastActivityAt: 300 }),
        row("waits", "a", { status: "running", lastActivityAt: 650 }), row("runs", "a", { status: "running", lastActivityAt: 650 }),
        row("off", "off", { status: "completed", finishedAt: 600 }),
      ],
      activityOf: (assigned) => assigned.id === "waits" ? "waiting-on-you" : "working",
    });
    expect(sinceLooked).toEqual({ since: 500, finished: 1, failed: 1, needYou: 2 });
  });
});
