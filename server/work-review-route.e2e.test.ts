// Real server and the scripted fake engine, driven the way the Work board drives POST /api/work/review: the person
// approves done work in a department with no QA bot and takes it back, sends work back with a reason, and is refused
// on work that is not done, on a QA bot's approval and on a send-back with no reason.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import type { OfficeWorkRow, OfficeWorkView, WorkReviewRequest } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { openSse } from "./testing/sse.ts";

it("approves, takes back and sends back done work from the board, moving its version and pushing each change", async () => {
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const events = await openSse(`${url}/api/events`, { origin: url });
  const work = (etag?: string) => fetch(`${url}/api/work`, { headers: etag ? { "if-none-match": etag } : {} });
  const rowsOf = (view: OfficeWorkView) => [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const rows = rowsOf(await (await work()).json() as OfficeWorkView);
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, review, replacedBy, revisions, task }) => ({ id, botName, state, parentId, review, replacedBy, revisions, task })))}`);
      });
    }
  }
  const review = async (body: WorkReviewRequest) => {
    const response = await fetch(`${url}/api/work/review`, { method: "POST", headers: { origin: url, "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() as any };
  };
  async function changes(body: WorkReviewRequest) {
    const before = (await work()).headers.get("etag")!;
    const seen = events.frames.length;
    const answer = await review(body);
    expect(answer.status, `${body.action} ${body.rowId}: ${JSON.stringify(answer.body)}`).toBe(200);
    await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000);
    const after = await work(before);
    expect(after.status, `${body.action} moves the board's version`).toBe(200);
    expect(after.headers.get("etag")).not.toBe(before);
    return answer.body;
  }
  async function refused(body: WorkReviewRequest, status: number, error: string | RegExp) {
    const before = (await work()).headers.get("etag")!;
    const answer = await review(body);
    expect(answer, `${body.action} ${body.rowId}`).toMatchObject({ status, body: { error: typeof error === "string" ? error : expect.stringMatching(error) } });
    expect((await work(before)).status, `a refused ${body.action} leaves the board's version`).toBe(304);
  }

  const caraMayAnswer = join(dataDir, "cara-may-answer");
  try {
    const lead = (await cli("new-bot", "--name", "Build lead", "--section", "Build")).bot;
    const ada = (await cli("new-bot", "--name", "Ada", "--section", "Build")).bot;
    const bo = (await cli("new-bot", "--name", "Bo", "--section", "Build")).bot;
    const cara = (await cli("new-bot", "--name", "Cara", "--section", "Build")).bot;
    const shipLead = (await cli("new-bot", "--name", "Ship lead", "--section", "Ship")).bot;
    const dee = (await cli("new-bot", "--name", "Dee", "--section", "Ship")).bot;
    const qa = (await cli("new-bot", "--name", "QA", "--section", "Ship")).bot;
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [lead.id]: {
        steps: [
          { arguments: { bot_ids: [ada.id], message: "Write the release note", thread: "new" } },
          { arguments: { bot_ids: [bo.id], message: "Build the CSV export", thread: "new" } },
          { arguments: { bot_ids: [cara.id], message: "Draw the usage chart", thread: "new" } },
        ],
        reply: "Sent", resumeReply: "All back",
      },
      [ada.id]: { reply: "Release note written" },
      [bo.id]: { reply: "CSV export built", byPrompt: [{ promptIncludes: "sent your finished work back", plan: { reply: "Header added" } }] },
      [cara.id]: { gateFile: caraMayAnswer, reply: "Chart drawn" },
      [shipLead.id]: { steps: [{ arguments: { bot_ids: [dee.id], message: "Package the build", thread: "new" } }], reply: "Sent", resumeReply: "Packaged" },
      [dee.id]: { reply: "Build packaged" },
      [qa.id]: { steps: [{ tool: "qa_review", arguments: { verdict: "approved" } }], reply: "Approved" },
    }));

    await cli("send", "--bot", lead.id, "--task", lead.activeTaskId, "--text", "Ship the release.");
    await cli("send", "--bot", shipLead.id, "--task", shipLead.activeTaskId, "--text", "Package the build.");
    const [note, csv, chart, packaged] = await board((rows) => {
      const of = (botId: string) => rows.find((row) => row.botId === botId);
      const found = [of(ada.id), of(bo.id), of(cara.id), of(dee.id)];
      return found[0]?.state === "done" && found[1]?.state === "done" && found[2]?.state === "working" && found[3]?.review?.state === "approved" ? found as OfficeWorkRow[] : undefined;
    });
    expect(note!.review).toBeUndefined();
    expect(packaged!.review).toMatchObject({ state: "approved", by: { botId: qa.id } });

    expect(await changes({ rowId: note!.id, action: "approve" })).toMatchObject({ ok: true, review: { state: "approved", by: { person: true } } });
    expect((await board((rows) => rows.find((row) => row.id === note!.id && row.review?.state === "approved")))!.review).toMatchObject({ by: { person: true } });
    expect(await changes({ rowId: note!.id, action: "undo" })).toEqual({ ok: true });
    await board((rows) => rows.find((row) => row.id === note!.id && row.review === undefined));

    expect(await changes({ rowId: csv!.id, action: "send-back", reason: "The header row is missing" })).toMatchObject({
      ok: true, review: { state: "sent-back", by: { person: true }, reason: "The header row is missing" },
    });
    const sentBack = await board((rows) => rows.find((row) => row.id === csv!.id && row.review?.state === "sent-back" && row.replacedBy));
    const fix = await board((rows) => rows.find((row) => row.id === sentBack.replacedBy && row.state === "done"));
    expect(fix).toMatchObject({ botId: bo.id, threadId: csv!.threadId, revisions: (csv!.revisions ?? 0) + 1 });

    await refused({ rowId: chart!.id, action: "approve" }, 409, "That work is not done yet.");
    await refused({ rowId: chart!.id, action: "send-back", reason: "Too early" }, 409, "That work is not done yet.");
    await refused({ rowId: packaged!.id, action: "undo" }, 409, "Only the person's own approval can be undone.");
    await refused({ rowId: note!.id, action: "undo" }, 409, "Only the person's own approval can be undone.");
    await refused({ rowId: csv!.id, action: "send-back", reason: "Again" }, 409, "That work was already sent back for a fix.");
    await refused({ rowId: csv!.id, action: "approve" }, 409, /sent back for a fix/);
    await refused({ rowId: note!.id, action: "send-back", reason: "  " }, 400, /reason is required/);
    await refused({ rowId: "no-such-row", action: "approve" }, 404, "No such work.");

    writeFileSync(caraMayAnswer, "go");
    await board((rows) => rows.find((row) => row.id === chart!.id && row.state === "done"));
  } finally {
    events.close();
    await session.close();
  }
}, 180_000);
