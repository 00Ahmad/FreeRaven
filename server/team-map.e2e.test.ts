// Real server and the scripted fake engine: the team map gives hand-off lines per direction and each bot's health, and the
// project map says since when each row has not moved.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkView } from "../shared/office-work.ts";
import type { TeamMapView } from "../shared/team-map.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("draws a lead's hand-off one way, tells each bot's state, and counts what finished since a given time", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const api = (path: string) => request(path, {}, url) as Promise<any>;
  const events = await openSse(`${url}/api/events`, { origin: url });
  async function until<T>(path: string, found: (view: any) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = await api(path);
      const picked = found(view);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`${path} never got there: ${JSON.stringify(view)}`);
      });
    }
  }
  try {
    const started = Date.now();
    const lead = (await cli("new-bot", "--name", "Lead")).bot;
    const writer = (await cli("new-bot", "--name", "Writer")).bot;
    const release = join(dataDir, "writer-may-answer");
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: { steps: [{ arguments: { bot_ids: [writer.id], message: "Write the launch note", thread: "new" } }], reply: "Sent", resumeReply: "Writer wrote it" },
      [writer.id]: { gateFile: release, reply: "Launch note written" },
    }));
    await expect(api("/api/team-map?range=year")).rejects.toThrow(/range/);

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have the writer write the launch note.");
    const running = await until("/api/team-map", (view: TeamMapView) =>
      view.lines.find((line) => line.sourceBotId === lead.id && line.targetBotId === writer.id && line.running === 1));
    expect(running.queued).toBe(0);
    const map = (await api(`/api/team-map?since=${started}`)) as TeamMapView;
    expect(map.range).toBe("all");
    expect(map.lines.some((line) => line.sourceBotId === writer.id)).toBe(false);
    const writerHealth = map.bots.find((bot) => bot.botId === writer.id)!;
    expect(writerHealth).toMatchObject({ state: "working", failed: 0 });
    expect(writerHealth.stateSince).toBeGreaterThanOrEqual(started);
    expect(map.sinceLooked).toEqual({ since: started, finished: 0, failed: 0, needYou: 0 });

    const work = (await api("/api/work")) as OfficeWorkView;
    const goal = work.goals.find((one) => one.rows.some((row) => row.botId === writer.id))!;
    for (const row of goal.rows) expect(row.stateSince).toBeGreaterThanOrEqual(started);
    expect(goal.blocking).toBeUndefined();

    writeFileSync(release, "go");
    const after = await until(`/api/team-map?since=${started}`, (view: TeamMapView) =>
      view.lines.length === 0 && view.sinceLooked!.finished >= 2 ? view : undefined);
    expect(after.sinceLooked).toMatchObject({ failed: 0, needYou: 0 });
    expect(after.bots.find((bot) => bot.botId === writer.id)!.lastActiveAt).toBeGreaterThanOrEqual(started);
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
