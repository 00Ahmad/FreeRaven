// Real server and the scripted fake engine: work the person stops, in a department with a QA bot, never enters review.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("never hands stopped work to QA, and refuses the person's approval of it", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const post = (path: string, body?: unknown) => fetch(`${url}${path}`, { method: "POST", headers: { origin: url, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) })
    .then(async (response) => ({ status: response.status, body: await response.json() }));
  const events = await openSse(`${url}/api/events`, { origin: url });
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await request("/api/work", {}, url)) as OfficeWorkView;
      const rows = [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, review, task }) => ({ id, botName, state, parentId, review, task })))}`);
      });
    }
  }
  try {
    const lead = (await cli("new-bot", "--name", "Build lead", "--section", "Build")).bot;
    const builder = (await cli("new-bot", "--name", "Ben", "--section", "Build")).bot;
    const qa = (await cli("new-bot", "--name", "QA", "--section", "Build")).bot;
    const lead2 = (await cli("new-bot", "--name", "Second lead", "--section", "Build")).bot;
    const never = join(dataDir, "never-written");
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: { steps: [{ arguments: { bot_ids: [builder.id], message: "Draft the PDF export", thread: "new" } }], reply: "Sent", resumeReply: "Stopped" },
      [lead2.id]: { steps: [{ arguments: { bot_ids: [builder.id], message: "Build the CSV export", thread: "new" } }], reply: "Sent", resumeReply: "Built" },
      [builder.id]: { reply: "CSV export built", byPrompt: [{ promptIncludes: "Draft the PDF", plan: { steps: [{ gateFile: never, tool: "list_bots", arguments: {} }], reply: "PDF drafted" } }] },
      [qa.id]: { reply: "Looked at it", steps: [{ tool: "qa_review", arguments: { verdict: "approved" } }] },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Ben draft the PDF export.");
    const drafting = await board((rows) => rows.find((row) => row.botId === builder.id && row.task.includes("Draft the PDF") && row.state === "working"));
    expect(await post(`/api/threads/${lead.activeTaskId}/job/${drafting.id}/stop`)).toEqual({ status: 200, body: { ok: true, outcome: "stopped" } });
    const stopped = await board((rows) => rows.find((row) => row.id === drafting.id && row.state === "stopped"));
    expect(await post("/api/work/review", { rowId: stopped.id, action: "approve" })).toMatchObject({ status: 409, body: { error: expect.stringMatching(/stopped/i) } });
    expect(await post("/api/work/review", { rowId: stopped.id, action: "send-back", reason: "Finish it" })).toMatchObject({ status: 409 });

    await cli("send", "--bot", lead2.id, "--task", lead2.activeTaskId, "--text", "Have Ben build the CSV export.");
    await board((rows) => rows.find((row) => row.botId === builder.id && row.task.includes("Build the CSV") && row.review?.state === "approved"));
    const rows = await board((all) => all);
    expect(rows.find((row) => row.id === stopped.id)).toMatchObject({ state: "stopped" });
    expect(rows.find((row) => row.id === stopped.id)?.review).toBeUndefined();
    expect(rows.filter((row) => row.botId === qa.id).map((row) => row.parentId)).not.toContain(stopped.id);
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
