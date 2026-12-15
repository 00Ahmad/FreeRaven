// The only provider is the launcher's fake CLI; the teammate waits on a gate.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { readHandoffs } from "./testing/handoff-rows.ts";

it("shows coordinate_bots work on the team map while it runs: ids, and the work's title for a reader who may open it", async () => {
  const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, { scripted: true });
  const api = async (path: string) => (await fetch(`${fixture.info.url}${path}`)).json() as Promise<any>;
  const control = (args: string[]) => runControlFr([...args, "--url", fixture.info.url]) as Promise<any>;
  try {
    const sender = (await control(["new-bot", "--name", "Map sender"])).bot;
    const teammate = (await control(["new-bot", "--name", "Map teammate"])).bot;
    const gate = join(fixture.info.dataDir, "map-teammate.gate");
    writeFileSync(join(fixture.info.dataDir, "room-plan.json"), JSON.stringify({
      [sender.id]: {
        steps: [{ arguments: { bot_ids: [teammate.id], request_key: "map-check", message: "PRIVATE_REQUEST_TEXT" } }],
        reply: "Sent.", resumeReply: "The teammate finished.",
      },
      [teammate.id]: { gateFile: gate, reply: "PRIVATE_RESULT_TEXT" },
    }));
    await control(["send", "--bot", sender.id, "--task", sender.activeTaskId, "--text", "Ask the teammate to check the map."]);
    const nodes = () => readHandoffs(fixture.info.dataDir);
    await expect.poll(() => { try { return nodes().find(node => node.botId === teammate.id)?.status; } catch { return undefined; } }, { timeout: 15_000 }).toBe("running");
    const workThread = nodes().find(node => node.botId === teammate.id)!.threadId;

    const live = await api("/api/team-map");
    expect(live.running).toEqual([{ sourceBotId: sender.id, targetBotId: teammate.id, threadId: workThread }]);
    expect(JSON.stringify(live)).not.toContain("PRIVATE_REQUEST_TEXT");
    expect(live.tasks).toEqual([{ botId: teammate.id, threadId: workThread, task: "@Map sender · work" }]);

    const work = await api("/api/work");
    expect(work.goals).toHaveLength(1);
    expect(work.goals[0]).toMatchObject({ lead: { botId: sender.id, name: "Map sender" }, threadId: sender.activeTaskId, state: "working", hidden: 0 });
    expect(work.goals[0].rows.map((row: { botId: string; state: string }) => [row.botId, row.state])).toEqual([[sender.id, "waiting"], [teammate.id, "working"]]);
    expect(work.goals[0].rows[1].task, "a reader who may open the work sees the request it was handed").toBe("PRIVATE_REQUEST_TEXT");

    writeFileSync(gate, "finish the teammate");
    expect((await control(["wait", "--bot", sender.id, "--task", sender.activeTaskId, "--timeout", "15"])).status).toBe("settled");
    await expect.poll(async () => (await api("/api/team-map")).running, { timeout: 15_000 }).toEqual([]);
    expect(JSON.stringify(await api("/api/team-map"))).not.toContain("PRIVATE_RESULT_TEXT");
    const done = await api("/api/work");
    expect(done.goals[0]).toMatchObject({ state: "done", counts: { done: 2 } });
    expect(done.goals[0].rows[1]).toMatchObject({ botId: teammate.id, state: "done", result: "PRIVATE_RESULT_TEXT" });
  } finally {
    await fixture.close();
  }
}, 45_000);
