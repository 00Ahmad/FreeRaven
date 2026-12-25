// A bot hands out a whole plan in one turn: the second piece waits, held, until the first has ended, then starts by itself
// and is told how the first ended. End to end on the scripted engine.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { readHandoffs } from "./testing/handoff-rows.ts";

const LINE = "PLAN: build the page, then check it";

it("holds a hand-off until the work it waits for has ended, then starts it", async () => {
  const session = await launchVerificationServer(process.env, undefined, undefined, undefined, undefined, { scripted: true });
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: session.info.url } }) as Promise<any>;
  try {
    const lead = (await cli("new-bot", "--name", "Lead")).bot;
    const builder = (await cli("new-bot", "--name", "Builder")).bot;
    const checker = (await cli("new-bot", "--name", "Checker")).bot;
    const planPath = join(session.info.dataDir, "room-plan.json");
    const started = join(session.info.dataDir, "build-started"), gate = join(session.info.dataDir, "build-gate");
    writeFileSync(planPath, JSON.stringify({
      [lead.id]: { script: [
        { key: "PLAN", match: [LINE], steps: [
          { arguments: { bot_ids: [builder.id], message: "BUILD the page" }, capture: { build: "\"requestId\":\\s*\"([\\w-]+)\"" } },
          { arguments: { bot_ids: [checker.id], message: "CHECK the page", waits_for: ["{{build}}", "not-a-real-id"] } },
        ], reply: "Both handed out." },
        { key: "BACK", match: ["Your downstream room requests have settled.", "BUILT-IT", "CHECKED-IT"], reply: "The plan is done." },
      ] },
      [builder.id]: { script: [{ key: "BUILD", match: ["BUILD the page"], readyFile: started, gateFile: gate, reply: "BUILT-IT" }] },
      [checker.id]: { script: [{ key: "CHECK", match: ["CHECK the page"], reply: "CHECKED-IT" }] },
    }));
    const turns = (): any[] => existsSync(`${planPath}.evidence.jsonl`)
      ? readFileSync(`${planPath}.evidence.jsonl`, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
    const handoff = (text: string) => readHandoffs(session.info.dataDir).find((node) => node.parentId && node.text.includes(text));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", LINE);
    await expect.poll(() => existsSync(started) && turns().some((turn) => turn.planKey === "PLAN"), { timeout: 20_000 }).toBe(true);
    const receipt = turns().find((turn) => turn.planKey === "PLAN").evidence.at(-1).response.result.content[0].text;
    expect(receipt).toContain("starts once 1 earlier assignment has ended; cannot wait for not-a-real-");
    // Longer than several busy ticks: a hand-off nothing held would have started by now.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect([handoff("BUILD")?.status, handoff("CHECK")?.status]).toEqual(["running", "queued"]);

    writeFileSync(gate, "go");
    await expect.poll(() => turns().some((turn) => turn.planKey === "BACK"), { timeout: 20_000 }).toBe(true);
    const told = JSON.stringify(turns().find((turn) => turn.planKey === "CHECK"));
    expect(told).toContain(`This was to start after other work: @Builder, assignment ${handoff("BUILD")!.id}, finished.`);
    expect(told).not.toContain("BUILT-IT");
    expect(handoff("CHECK")?.status).toBe("completed");
  } finally {
    await session.close();
  }
}, 120_000);
