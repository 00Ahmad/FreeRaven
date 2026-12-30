// Real server and the scripted fake engine: a one-way notice (reply "none") to a builder whose department has a QA bot
// is not work to review, while a fix the QA bot sent back, which the server also sends with reply "none", is.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("never hands a one-way notice to QA, and still re-reviews a sent-back fix", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const api = (path: string) => request(path, {}, url) as Promise<any>;
  const events = await openSse(`${url}/api/events`, { origin: url });
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await api("/api/work")) as OfficeWorkView;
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
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: {
        reply: "Done",
        byPrompt: [
          { promptIncludes: "Tell Ben", plan: { steps: [{ arguments: { bot_ids: [builder.id], message: "FYI: the CSV schema moved to v2", thread: "new", reply: "none" } }], reply: "Told Ben" } },
          { promptIncludes: "Have Ben build", plan: { steps: [{ arguments: { bot_ids: [builder.id], message: "Build the CSV export", thread: "new" } }], reply: "Sent to Ben", resumeReply: "Ben built it" } },
        ],
      },
      [builder.id]: {
        reply: "CSV export built",
        byPrompt: [
          { promptIncludes: "sent your finished work back", plan: { reply: "Header added" } },
          { promptIncludes: "CSV schema moved", plan: { reply: "Noted the v2 schema" } },
        ],
      },
      [qa.id]: {
        reply: "Looked at it",
        byPrompt: [
          { promptIncludes: "after a fix", plan: { steps: [{ tool: "qa_review", arguments: { verdict: "approved", checks: [{ text: "Header row", state: "pass" }] } }], reply: "Approved" } },
          { promptIncludes: "Build the CSV export", plan: { steps: [{ tool: "qa_review", arguments: { verdict: "sent-back", reason: "The header row is missing" } }], reply: "Sent back" } },
        ],
      },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Tell Ben the CSV schema moved.");
    const notice = await board((rows) => rows.find((row) => row.botId === builder.id && row.task.includes("CSV schema moved") && row.state === "done"));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Ben build the CSV export.");
    const built = await board((rows) => rows.find((row) => row.botId === builder.id && row.task.includes("Build the CSV export") && row.review?.state === "sent-back" && row.replacedBy));
    const fix = await board((rows) => rows.find((row) => row.id === built.replacedBy && row.state === "done" && row.review?.state === "approved"));
    expect(fix).toMatchObject({ botId: builder.id, revisions: 1, review: { state: "approved", by: { botId: qa.id } } });

    const rows = await board((all) => all);
    expect(rows.find((row) => row.id === notice.id)?.review).toBeUndefined();
    expect(rows.filter((row) => row.botId === qa.id).map((row) => row.parentId).sort()).toEqual([built.id, fix.id].sort());
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
