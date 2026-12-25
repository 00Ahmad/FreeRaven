import { afterAll, beforeAll, expect, it } from "vitest";

import type { OfficeWorkRow, OfficeWorkView } from "../../shared/office-work.ts";
import { GAME, MARKETING, startWorkOffice, type Staff, type WorkOffice } from "./work-office-fixture.ts";

let office: WorkOffice;
beforeAll(async () => { office = await startWorkOffice(); }, 60_000);
afterAll(async () => { await office?.close(); });

const view = () => office.api<OfficeWorkView>("/api/work?range=today");
const row = async (name: Staff): Promise<OfficeWorkRow | undefined> => {
  const { goals, singles = [] } = await view();
  return [...goals.flatMap((goal) => goal.rows), ...singles].find((each) => each.botId === office.ids[name]);
};
const reaches = (name: Staff, state: OfficeWorkRow["state"]) => expect.poll(async () => (await row(name))?.state, { timeout: 30_000 }).toBe(state);
const respond = (threadId: string, body: object) => office.api(`/api/threads/${threadId}/respond`, body);

it("reports each department's work with its steps, what it asks and what it waits for, and answers from there", async () => {
  await Promise.all([reaches("Audio", "needs-you"), reaches("Planner", "needs-you"), reaches("Tester", "waiting"), reaches("Coder", "working"), reaches("Designer", "failed"), reaches("Analyst", "done")]);
  const { goals, singles } = await view();
  expect(Object.fromEntries(goals.map((goal) => [goal.title, goal.departments]))).toEqual({
    "Build Space Runner": [GAME], "Fix the lost saves in Puzzle Island": [GAME], "Run the spring campaign": [MARKETING],
  });
  expect(singles?.map((each) => each.botName)).toEqual(["Analyst"]);

  const [rex, builder, audio, tester, planner] = await Promise.all((["Rex", "Builder", "Audio", "Tester", "Planner"] as const).map(row));
  expect(builder).toMatchObject({
    parentId: rex!.id, handedBy: { name: "Rex" }, department: GAME, scope: "Build level 2\nTen platforms, three enemies.",
    doneWhen: "It can be finished in two minutes.", plan: { done: 2, total: 4 },
  });
  expect(new Set(tester!.needs)).toEqual(new Set([builder!.id, audio!.id]));
  expect(audio!.ask).toMatchObject({ kind: "question", text: "Is the shorter sound OK?", options: ["Yes", "No"] });
  expect(planner!.ask).toMatchObject({ kind: "approval", tool: "Bash", text: "git push origin campaign" });

  const maya = (await row("Maya"))!;
  await office.api(`/api/bots/${maya.botId}/messages`, { text: "Please try this again: Draw the banner", threadId: maya.threadId });
  const campaigns = async () => (await view()).goals.filter((goal) => goal.title === "Run the spring campaign");
  const banners = async () => (await campaigns()).flatMap((goal) => goal.rows).filter((each) => each.botId === office.ids.Designer);
  await expect.poll(async () => (await banners()).map((each) => [each.state, each.revisions]), { timeout: 30_000 }).toEqual([["failed", 0], ["failed", 1]]);
  expect(await campaigns()).toHaveLength(1);
  const [tried, again] = await banners();
  expect(tried!.replacedBy).toBe(again!.id);

  const question = audio!.ask as Extract<OfficeWorkRow["ask"], { kind: "question" }>;
  await respond(question.threadId, { requestId: question.requestId, behavior: "answer", message: "Yes" });
  await reaches("Audio", "done");
  expect((await row("Tester"))?.state).toBe("waiting");
  office.finish("Builder");
  await Promise.all([reaches("Tester", "done"), reaches("Rex", "done")]);

  const approval = planner!.ask as Extract<OfficeWorkRow["ask"], { kind: "approval" }>;
  await respond(approval.threadId, { requestId: approval.requestId, behavior: "deny" });
  await reaches("Planner", "done");
  expect((await row("Planner"))?.result).toContain("The posts are not scheduled.");

  await office.server.stop();
  await office.server.start();
  expect(new Set((await row("Tester"))?.needs)).toEqual(new Set([builder!.id, audio!.id]));
  expect((await row("Builder"))?.plan).toMatchObject({ total: 4 });
}, 120_000);
