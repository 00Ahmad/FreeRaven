// Real server and the scripted fake engine: a QA check fails, FreeRaven's automatic retry fails too, and the person
// asks again in the check's own conversation; each new run takes the failed one's place, and the last gives the verdict.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("replaces a failed QA check with the re-check asked in its conversation, and takes the re-check's verdict", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const events = await openSse(`${url}/api/events`, { origin: url });
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await request("/api/work", {}, url)) as OfficeWorkView;
      const rows = [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, review, task, replacedBy }) => ({ id, botName, state, parentId, review, task, replacedBy })))}`);
      });
    }
  }
  try {
    const lead = (await cli("new-bot", "--name", "Ops lead", "--section", "Ops")).bot;
    const sol = (await cli("new-bot", "--name", "Sol", "--section", "Ops")).bot;
    const qa = (await cli("new-bot", "--name", "QA", "--section", "Ops")).bot;
    const verdictGate = join(dataDir, "recheck-may-answer");
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: { steps: [{ arguments: { bot_ids: [sol.id], message: "Rotate the beacon keys", thread: "new" } }], reply: "Sent to Sol", resumeReply: "Sol rotated them" },
      [sol.id]: { reply: "Keys rotated" },
      [qa.id]: {
        fail: true,
        byPrompt: [{ promptIncludes: "Please check this again", plan: { timeoutMs: 120_000, steps: [{ gateFile: verdictGate, tool: "qa_review", arguments: { verdict: "approved", checks: [{ text: "Keys rotated", state: "pass" }] } }], reply: "Checked again" } }],
      },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Have Sol rotate the beacon keys.");
    const solsRow = (rows: OfficeWorkRow[]) => rows.find((row) => row.botId === sol.id && row.task.includes("Rotate the beacon keys"));
    const current = (rows: OfficeWorkRow[]) => rows.filter((row) => row.botId === qa.id && !row.replacedBy);
    const retried = await board((rows) => {
      const [only] = current(rows);
      return current(rows).length === 1 && only!.state === "failed" && rows.some((row) => row.botId === qa.id && row.replacedBy === only!.id) ? only : undefined;
    });
    const failed = await board((rows) => rows.find((row) => row.replacedBy === retried.id));
    const work = await board((rows) => solsRow(rows)?.review?.state === "waiting" ? solsRow(rows) : undefined);
    expect(failed).toMatchObject({ state: "failed", parentId: work.id });
    expect(retried).toMatchObject({ threadId: failed.threadId, parentId: work.id, task: failed.task });
    expect(retried.task).not.toMatch(/^\[From /);

    await cli("send", "--bot", qa.id, "--task", failed.threadId, "--text", "Please check this again: Rotate the beacon keys");
    const recheck = await board((rows) => {
      const replaced = rows.find((row) => row.id === retried.id)?.replacedBy;
      return replaced ? rows.find((row) => row.id === replaced) : undefined;
    });
    expect(recheck).toMatchObject({ botId: qa.id, threadId: failed.threadId, parentId: work.id });
    const checking = await board((rows) => solsRow(rows)?.review?.state === "checking" ? solsRow(rows) : undefined);
    expect(checking.review).toMatchObject({ by: { botId: qa.id } });

    writeFileSync(verdictGate, "go");
    const approved = await board((rows) => solsRow(rows)?.review?.state === "approved" ? solsRow(rows) : undefined);
    expect(approved.review).toMatchObject({ by: { botId: qa.id }, checks: [{ text: "Keys rotated", state: "pass" }] });
    const rows = await board((all) => all.find((row) => row.id === recheck.id)?.state === "done" ? all : undefined);
    const qaRows = rows.filter((row) => row.botId === qa.id);
    expect(qaRows.map((row) => [row.id, row.parentId, row.replacedBy])).toEqual([[failed.id, work.id, retried.id], [retried.id, work.id, recheck.id], [recheck.id, work.id, undefined]]);
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
