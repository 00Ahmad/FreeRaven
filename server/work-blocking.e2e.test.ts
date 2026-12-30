// Real server and the scripted fake engine: a goal stuck on a failed hand-off and one stuck on a question for the person
// name the chain down to that row on /api/work, and the team map counts the failure and the wait; once the goal ends,
// nothing is blocking.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeGoal, OfficeWorkView } from "../shared/office-work.ts";
import type { TeamMapView } from "../shared/team-map.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("names the row a goal is stuck on, failed or waiting on the person, and clears it once the goal ends", async () => {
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
  const goalOf = (botId: string) => (view: OfficeWorkView) => view.goals.find((goal) => goal.rows.some((row) => row.botId === botId));
  try {
    const started = Date.now();
    const lead = (await cli("new-bot", "--name", "Build lead", "--section", "Build")).bot;
    const ben = (await cli("new-bot", "--name", "Ben", "--section", "Build")).bot;
    const cara = (await cli("new-bot", "--name", "Cara", "--section", "Build")).bot;
    const setupLead = (await cli("new-bot", "--name", "Setup lead", "--section", "Ops")).bot;
    const dee = (await cli("new-bot", "--name", "Dee", "--section", "Ops")).bot;
    const caraMayAnswer = join(dataDir, "cara-may-answer");
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: {
        steps: [
          { arguments: { bot_ids: [ben.id], message: "Build the CSV export", thread: "new" } },
          { arguments: { bot_ids: [cara.id], message: "Write the release note", thread: "new" } },
        ],
        reply: "Sent to Ben and Cara", resumeReply: "Ben failed, Cara wrote the note",
      },
      [ben.id]: { fail: true, reply: "never" },
      [cara.id]: { gateFile: caraMayAnswer, reply: "Release note written" },
      [setupLead.id]: { steps: [{ arguments: { bot_ids: [dee.id], message: "Set up the xAI model", thread: "new" } }], reply: "Sent to Dee", resumeReply: "Dee set it up" },
      [dee.id]: { steps: [{ tool: "request_credential", arguments: { credential_id: "xaiApiKey", reason: "The xAI model needs a key" } }], reply: "Waiting for the key." },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Ben build the CSV export and Cara write the release note.");
    const failedGoal = await until("/api/work", (view: OfficeWorkView) => {
      const goal = goalOf(ben.id)(view);
      return goal?.rows.some((row) => row.botId === ben.id && row.state === "failed") && goal.rows.some((row) => row.botId === cara.id && row.state === "working") ? goal : undefined;
    });
    const leadRow = failedGoal.rows.find((row) => row.botId === lead.id)!;
    const benRow = failedGoal.rows.find((row) => row.botId === ben.id)!;
    expect(leadRow.state).toBe("waiting");
    expect(benRow.replacedBy).toBeUndefined();
    expect(failedGoal.blocking).toEqual([leadRow.id, benRow.id]);

    await cli("send", "--bot", setupLead.id, "--task", setupLead.activeTaskId, "--text", "Have Dee set up the xAI model.");
    const askingGoal = await until("/api/work", (view: OfficeWorkView) => {
      const goal = goalOf(dee.id)(view);
      return goal?.rows.some((row) => row.botId === dee.id && row.state === "needs-you") ? goal : undefined;
    });
    const setupRow = askingGoal.rows.find((row) => row.botId === setupLead.id)!;
    const deeRow = askingGoal.rows.find((row) => row.botId === dee.id)!;
    expect(askingGoal.blocking).toEqual([setupRow.id, deeRow.id]);
    expect(deeRow.ask).toBeDefined();

    const map = (await api(`/api/team-map?since=${started}`)) as TeamMapView;
    expect(map.bots.find((bot) => bot.botId === ben.id)).toMatchObject({ failed: 1 });
    expect(map.bots.find((bot) => bot.botId === cara.id)).toMatchObject({ state: "working", failed: 0 });
    expect(map.sinceLooked).toMatchObject({ since: started, failed: 1, needYou: 1 });

    writeFileSync(caraMayAnswer, "go");
    const ended = await until("/api/work", (view: OfficeWorkView) => {
      const goal = goalOf(ben.id)(view);
      return goal?.rows.find((row) => row.id === leadRow.id)?.state === "done" ? goal : undefined;
    }) as OfficeGoal;
    expect(ended.blocking).toBeUndefined();
    expect(goalOf(dee.id)((await api("/api/work")) as OfficeWorkView)?.blocking).toEqual([setupRow.id, deeRow.id]);
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
