// Real server and the scripted fake engine: done work goes to the department's QA bot, which sends it back once and
// approves the fix; a department without one leaves the approval to the person.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("hands done work to QA, reopens it with its builder when sent back, and lets the person approve where no QA bot is", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const api = (path: string, body?: unknown) => request(path, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }, url) as Promise<any>;
  const events = await openSse(`${url}/api/events`, { origin: url });
  /** Reads the board again on every change notice until `found` picks something from it. */
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await api("/api/work")) as OfficeWorkView;
      const rows = [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, review }) => ({ id, botName, state, parentId, review })))}`);
      });
    }
  }
  try {
    const lead = (await cli("new-bot", "--name", "Build lead", "--section", "Build")).bot;
    const builder = (await cli("new-bot", "--name", "Ben", "--section", "Build")).bot;
    const qa = (await cli("new-bot", "--name", "QA", "--section", "Build")).bot;
    const designLead = (await cli("new-bot", "--name", "Design lead", "--section", "Design")).bot;
    const designer = (await cli("new-bot", "--name", "Dee", "--section", "Design")).bot;
    const planPath = join(dataDir, "room-plan.json"), checking = join(dataDir, "qa-may-answer");
    writeFileSync(planPath, JSON.stringify({
      [lead.id]: { steps: [{ arguments: { bot_ids: [builder.id], message: "Build the CSV export", thread: "new" } }], reply: "Sent to Ben", resumeReply: "Ben built it" },
      [builder.id]: { reply: "CSV export built", byPrompt: [{ promptIncludes: "sent your finished work back", plan: { reply: "Header added" } }] },
      [qa.id]: {
        steps: [{ gateFile: checking, tool: "qa_review", arguments: { verdict: "sent-back", reason: "The header row is missing", checks: [{ text: "Header row", state: "fail" }] } }],
        reply: "Sent back",
        byPrompt: [{ promptIncludes: "after a fix", plan: { steps: [{ tool: "qa_review", arguments: { verdict: "approved", checks: [{ text: "Header row", state: "pass" }] } }], reply: "Approved" } }],
      },
      [designLead.id]: { steps: [{ arguments: { bot_ids: [designer.id], message: "Draw the export icon", thread: "new" } }], reply: "Sent to Dee", resumeReply: "Dee drew it" },
      [designer.id]: { reply: "Icon drawn" },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Ben build the CSV export.");
    const built = (rows: OfficeWorkRow[]) => rows.find((row) => row.botId === builder.id && row.task.includes("Build the CSV export"));
    const first = await board((rows) => built(rows)?.review?.state === "checking" ? built(rows) : undefined);
    expect(first).toMatchObject({ state: "done", review: { state: "checking", by: { botId: qa.id, name: "QA" } } });
    const qaRow = await board((rows) => rows.find((row) => row.botId === qa.id && row.state === "working"));
    expect(qaRow.parentId).toBe(first.id);

    writeFileSync(checking, "go");
    const sentBack = await board((rows) => {
      const row = rows.find((one) => one.id === first.id);
      return row?.review?.state === "sent-back" && row.replacedBy ? row : undefined;
    });
    expect(sentBack.review).toMatchObject({ by: { botId: qa.id }, reason: "The header row is missing", checks: [{ text: "Header row", state: "fail" }] });
    const fix = await board((rows) => rows.find((row) => row.id === sentBack.replacedBy && row.state === "done" && row.review?.state === "approved"));
    expect(fix).toMatchObject({ botId: builder.id, threadId: first.threadId, revisions: 1, review: { by: { botId: qa.id }, checks: [{ text: "Header row", state: "pass" }] } });
    await expect(api("/api/work/review", { rowId: fix.id, action: "undo" })).rejects.toThrow(/approval/i);

    await cli("send", "--bot", designLead.id, "--task", designLead.activeTaskId, "--text", "Have Dee draw the export icon.");
    const icon = await board((rows) => rows.find((row) => row.botId === designer.id && row.state === "done"));
    expect(icon.review).toBeUndefined();
    const generation = (await fetch(`${url}/api/work`, { headers: { origin: url } })).headers.get("etag");
    expect(await api("/api/work/review", { rowId: icon.id, action: "approve" })).toEqual({ ok: true, review: expect.objectContaining({ state: "approved", by: { person: true } }) });
    expect((await fetch(`${url}/api/work`, { headers: { origin: url, "if-none-match": generation! } })).status).toBe(200);
    expect((await board((rows) => rows.find((row) => row.id === icon.id)))!.review).toMatchObject({ state: "approved", by: { person: true } });
    expect(await api("/api/work/review", { rowId: icon.id, action: "undo" })).toEqual({ ok: true });
    expect((await board((rows) => rows.find((row) => row.id === icon.id)))!.review).toBeUndefined();

    const stored = JSON.parse(readFileSync(join(dataDir, "work-reviews.json"), "utf8"));
    expect(stored.version).toBe(1);
    expect(stored.reviews[fix.id].state).toBe("approved");
    expect(existsSync(`${planPath}.evidence.jsonl`)).toBe(true);
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
