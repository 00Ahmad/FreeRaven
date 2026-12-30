// Real server and the scripted fake engine, restarted while the QA bot is checking done work: the check starts again
// and its verdict still lands, and a check the restarts cut for good leaves the work waiting, never stuck in checking.
import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr, verificationServerEnvironment } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { waitForExit } from "./testing/cleanup.ts";
import { openSse, type SseRecorder } from "./testing/sse.ts";

async function withCheckingWork(test: (f: { url: string; gate: string; builtId: string; qaId: string; restart(): Promise<void>; board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> }) => Promise<void>) {
  const fixture = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir, logPath } = fixture.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const running: ChildProcess[] = [];
  let current: ChildProcess = fixture.child;
  let events: SseRecorder = await openSse(`${url}/api/events`, { origin: url });
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await request("/api/work", {}, url)) as OfficeWorkView;
      const rows = [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, review }) => ({ id, botName, state, parentId, review })))}`);
      });
    }
  }
  async function restart(): Promise<void> {
    events.close();
    await waitForExit(current, { signal: "SIGTERM" });
    const log = openSync(logPath, "a", 0o600);
    current = spawn(process.execPath, ["--experimental-strip-types", fileURLToPath(new URL("./index.ts", import.meta.url))], {
      cwd: fileURLToPath(new URL("..", import.meta.url)), env: verificationServerEnvironment(process.env, dataDir, Number(new URL(url).port)), stdio: ["ignore", log, log],
    });
    closeSync(log);
    running.push(current);
    await expect.poll(async () => {
      if (current.exitCode !== null) throw new Error(`the server exited:\n${readFileSync(logPath, "utf8").slice(-4_000)}`);
      return fetch(`${url}/api/health`).then((response) => response.ok).catch(() => false);
    }, { timeout: 30_000, interval: 150 }).toBe(true);
    events = await openSse(`${url}/api/events`, { origin: url });
  }
  try {
    const lead = (await cli("new-bot", "--name", "Build lead", "--section", "Build")).bot;
    const builder = (await cli("new-bot", "--name", "Ben", "--section", "Build")).bot;
    const qa = (await cli("new-bot", "--name", "QA", "--section", "Build")).bot;
    const gate = join(dataDir, "qa-may-answer");
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: { steps: [{ arguments: { bot_ids: [builder.id], message: "Build the CSV export", thread: "new" } }], reply: "Sent to Ben", resumeReply: "Ben built it" },
      [builder.id]: { reply: "CSV export built" },
      [qa.id]: { steps: [{ gateFile: gate, tool: "qa_review", arguments: { verdict: "approved", checks: [{ text: "Header row", state: "pass" }] } }], reply: "Approved" },
    }));
    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Ben build the CSV export.");
    const built = await board((rows) => rows.find((row) => row.botId === builder.id && row.review?.state === "checking"));
    await board((rows) => rows.find((row) => row.botId === qa.id && row.parentId === built.id && row.state === "working"));
    await test({ url, gate, builtId: built.id, qaId: qa.id, restart, board });
    expect(readFileSync(logPath, "utf8")).not.toMatch(/ReferenceError|TypeError|work review: .* was not handed/);
  } finally {
    events.close();
    for (const child of running) await waitForExit(child, { signal: "SIGTERM" });
    await fixture.close();
  }
}

it("starts the QA check again after a restart and records its verdict", () => withCheckingWork(async (f) => {
  await f.restart();
  const after = await f.board((rows) => rows.find((row) => row.id === f.builtId));
  expect(after.review).toMatchObject({ state: "checking", by: { botId: f.qaId } });
  writeFileSync(f.gate, "go");
  const approved = await f.board((rows) => rows.find((row) => row.id === f.builtId && row.review?.state === "approved"));
  expect(approved.review).toMatchObject({ by: { botId: f.qaId }, checks: [{ text: "Header row", state: "pass" }] });
  const checks = await f.board((rows) => rows.filter((row) => row.botId === f.qaId));
  expect(checks).toHaveLength(1);
}), 240_000);

it("leaves the work waiting for QA, not checking, when restarts cut the check for good, and the person can still approve it", () => withCheckingWork(async (f) => {
  await f.restart();
  await f.board((rows) => rows.find((row) => row.botId === f.qaId && row.parentId === f.builtId && row.state === "working"));
  await f.restart();
  const cut = await f.board((rows) => rows.find((row) => row.botId === f.qaId && row.parentId === f.builtId && row.state === "failed"));
  expect(cut).toBeDefined();
  const waiting = await f.board((rows) => rows.find((row) => row.id === f.builtId && row.review?.state !== "checking"));
  expect(waiting.review).toMatchObject({ state: "waiting", by: { botId: f.qaId } });
  expect(await request("/api/work/review", { method: "POST", body: JSON.stringify({ rowId: f.builtId, action: "approve" }) }, f.url))
    .toEqual({ ok: true, review: expect.objectContaining({ state: "approved", by: { person: true } }) });
}), 300_000);
