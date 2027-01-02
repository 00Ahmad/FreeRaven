import { describe, expect, it } from "vitest";

import type { OfficePlan } from "../shared/office-work.ts";
import { AUTO_RETRY_LEAD } from "./incidents.ts";
import type { OfficeWorkInput } from "./office-work/input.ts";
import { OFFICE_REACH } from "./office-work/range.ts";
import { officeRowState } from "./office-work/row-state.ts";
import { ROWS_PER_READ } from "./office-work/trees.ts";
import { officeWork } from "./office-work.ts";
import { AUTHORITY, botWho, fromNote, relayedWho, routineWho } from "./provenance-label.ts";
import type { Assignment } from "./runtime/types.ts";
import type { Message } from "./store.ts";

const NAMES: Record<string, string> = { atlas: "Atlas", writer: "Writer", scout: "Scout", payroll: "Payroll" };
const TITLES: Record<string, string> = { "t-atlas": "Relaunch the website", "t-writer": "@Atlas · work", "t-scout": "@Atlas · work" };

function row(id: string, patch: Partial<Assignment> & { botId?: string; threadId?: string } = {}): Assignment {
  const { botId = "atlas", threadId = `t-${botId}`, ...rest } = patch;
  return {
    id, rootId: rest.parentId ? "root" : id, depth: rest.parentId ? 1 : 0, origin: { kind: "person", source: "chat" },
    requester: { kind: "person", threadId: "t-atlas", botId: "atlas" },
    assignee: { botId, destination: { kind: "work_thread", threadId } },
    mode: "work", reply: "resume", brief: "Relaunch our website before Friday", status: "running", level: "full", levelSource: "own",
    executions: 1, restarts: 0, createdAt: 1_000, lastActivityAt: 1_000, result: "", rework: false, version: 1, ...rest,
  };
}

function input(rows: Assignment[], patch: Partial<OfficeWorkInput> = {}): OfficeWorkInput {
  return {
    now: 50_000, rows,
    nameOf: (botId) => NAMES[botId], titleOf: (r) => TITLES[r.assignee.destination.threadId], activityOf: () => undefined,
    visible: () => true, planOf: () => undefined, ...patch,
  };
}

const tree = () => [
  row("root", { status: "waiting" }),
  row("as-writer", { parentId: "root", botId: "writer", status: "running", brief: "Draft the About page", createdAt: 1_100, startedAt: 1_150 }),
  row("as-scout", { parentId: "root", botId: "scout", status: "completed", brief: "List 5 competitor sites\nwith links", result: "Five sites, one file", createdAt: 1_200, finishedAt: 1_900 }),
  row("as-payroll", { parentId: "root", botId: "payroll", status: "needs_input", question: "Which budget?", brief: "Check the salaries", result: "PRIVATE", createdAt: 1_300 }),
];

describe("what the office is working on", () => {
  it("makes a goal of a person's request titled by its conversation, each hand-off row by the request it was handed", () => {
    const view = officeWork(input(tree()));
    expect(view.now).toBe(50_000);
    expect(view.goals).toHaveLength(1);
    const [goal] = view.goals;
    expect(goal).toMatchObject({
      id: "root", title: "Relaunch the website", lead: { botId: "atlas", name: "Atlas" }, threadId: "t-atlas", startedAt: 1_000,
      state: "needs-you", hidden: 0, counts: { "needs-you": 1, working: 1, waiting: 1, done: 1, failed: 0, stopped: 0 },
    });
    expect(goal!.finishedAt).toBeUndefined();
    expect(goal!.rows.map((r) => [r.botName, r.task, r.state])).toEqual([
      ["Atlas", "Relaunch the website", "waiting"],
      ["Writer", "Draft the About page", "working"],
      ["Scout", "List 5 competitor sites", "done"],
      ["Payroll", "Check the salaries", "needs-you"],
    ]);
    expect(goal!.rows[2]).toMatchObject({ result: "Five sites, one file", finishedAt: 1_900 });
    expect(goal!.rows[3]).toMatchObject({ question: "Which budget?" });
  });

  it("never describes a row the reader may not open, and counts it as hidden", () => {
    const view = officeWork(input(tree(), { visible: (threadId) => threadId !== "t-payroll" }));
    const [goal] = view.goals;
    expect(goal!.hidden).toBe(1);
    expect(goal!.rows.map((r) => r.botId)).toEqual(["atlas", "writer", "scout"]);
    expect(goal!.counts["needs-you"]).toBe(0);
    expect(goal!.state).toBe("working");
    const sent = JSON.stringify(view);
    for (const secret of ["Payroll", "payroll", "Which budget?", "Check the salaries", "PRIVATE", "as-payroll", "t-payroll"]) expect(sent).not.toContain(secret);
  });

  it("leaves out a goal whose lead conversation the reader may not open, even with rows they could", () => {
    const view = officeWork(input(tree(), { visible: (threadId) => threadId !== "t-atlas" }));
    expect(view.goals).toEqual([]);
  });

  it("is only a person's request: a routine's or a webhook's work is not a goal", () => {
    const routine = tree().map((r) => ({ ...r, origin: { kind: "routine" as const, source: "routine" as const } }));
    const outside = tree().map((r) => ({ ...r, origin: { kind: "outside" as const, source: "webhook" as const } }));
    expect(officeWork(input(routine)).goals).toEqual([]);
    expect(officeWork(input(outside)).goals).toEqual([]);
  });

  it("keeps a finished request only when it handed work out; a chat that just answered is not work", () => {
    const answered = officeWork(input([row("hi", { status: "completed", finishedAt: 1_100, result: "Hello" })]));
    expect(answered.goals).toEqual([]);
    const running = officeWork(input([row("hi", { status: "running" })]));
    expect(running.goals.map((g) => [g.id, g.state])).toEqual([["hi", "working"]]);
    const finished = tree().map((r) => r.id === "root" ? { ...r, status: "completed" as const, finishedAt: 2_000, result: "All done" } : r);
    expect(officeWork(input(finished)).goals[0]).toMatchObject({ state: "done", finishedAt: 2_000 });
  });

  it("lists goals newest first and at most twenty", () => {
    const rows = Array.from({ length: 25 }, (_, i) => row(`g${i}`, { threadId: `t-${i}`, createdAt: 1_000 + i }));
    const goals = officeWork(input(rows)).goals;
    expect(goals).toHaveLength(20);
    expect(goals[0]!.id).toBe("g24");
    expect(goals.at(-1)!.id).toBe("g5");
  });

  it("titles a conversation with no title by the first line of its request, clipped", () => {
    const long = `${"word ".repeat(40)}\nsecond line`;
    const [goal] = officeWork(input([row("root", { brief: long, assignee: { botId: "x", destination: { kind: "work_thread", threadId: "t-x" } } })])).goals;
    expect(goal!.title.length).toBeLessThanOrEqual(120);
    expect(goal!.title.endsWith("…")).toBe(true);
    expect(goal!.lead.name).toBe("x");
  });

  it("reads the lead's plan from when the request began until it ended", () => {
    const asked: Array<[string, number, number | undefined]> = [];
    const plan: OfficePlan = { steps: [{ text: "Make the plan", state: "done" }, { text: "Hand out the work", state: "doing" }], done: 1, total: 2 };
    const planOf = (threadId: string, from: number, until?: number) => { asked.push([threadId, from, until]); return plan; };
    expect(officeWork(input(tree(), { planOf })).goals[0]!.plan).toEqual(plan);
    const finished = tree().map((r) => r.id === "root" ? { ...r, status: "completed" as const, finishedAt: 2_000 } : r);
    officeWork(input(finished, { planOf }));
    const lead = asked.filter(([threadId]) => threadId === "t-atlas");
    expect(lead).toEqual([["t-atlas", 1_000, undefined], ["t-atlas", 1_000, undefined], ["t-atlas", 1_000, 2_000], ["t-atlas", 1_000, 2_000]]);
  });

  it("asks for no plan for a goal the reader may not see", () => {
    let asked = 0;
    officeWork(input(tree(), { visible: () => false, planOf: () => { asked += 1; return undefined; } }));
    expect(asked).toBe(0);
  });

  it("clips a long result like a job does", () => {
    const rows = [row("root", { status: "waiting" }), row("as-scout", { parentId: "root", botId: "scout", status: "completed", result: "x".repeat(400) })];
    const result = officeWork(input(rows)).goals[0]!.rows[1]!.result!;
    expect(result).toHaveLength(281);
    expect(result.endsWith("…")).toBe(true);
  });

  it("covers a day, a week or the 30 days finished work is kept, and lists more the further back it reaches", () => {
    const day = 86_400_000;
    expect([OFFICE_REACH.today.windowMs, OFFICE_REACH.week.windowMs, OFFICE_REACH.all.windowMs]).toEqual([day, 7 * day, 30 * day]);
    const rows = Array.from({ length: 200 }, (_, i) => row(`g${i}`, { threadId: `t-${i}`, createdAt: 1_000 + i }));
    expect(officeWork(input(rows))).toMatchObject({ moreGoals: 180 });
    expect(officeWork(input(rows, { range: "week" })).goals).toHaveLength(60);
    expect(officeWork(input(rows, { range: "all" }))).toMatchObject({ moreGoals: 50 });
    expect(officeWork(input(rows.slice(0, 20)))).not.toHaveProperty("moreGoals");
  });
});

describe("several requests in one conversation with a lead", () => {
  const under = (rootId: string, id: string, patch: Parameters<typeof row>[1]) => ({ ...row(id, { parentId: rootId, ...patch }), rootId });
  const campaign = () => [
    row("root", { status: "waiting", brief: "Run the campaign" }),
    under("root", "banner", { botId: "writer", status: "failed", brief: "Draw the banner", createdAt: 1_100, finishedAt: 1_200 }),
    under("root", "posts", { botId: "payroll", status: "running", brief: "Schedule the posts", createdAt: 1_110 }),
  ];
  const retry = (status: Assignment["status"] = "waiting") => [
    row("retry", { status, brief: "Please try the banner again", createdAt: 2_000, ...(status === "completed" ? { finishedAt: 2_900 } : {}) }),
    under("retry", "banner-2", { botId: "writer", status: "running", brief: "Draw the banner", createdAt: 2_100, needs: ["posts"] }),
  ];

  it("are one goal with one lead's row, and another try takes the place of the one that failed", () => {
    const { goals } = officeWork(input([...campaign(), ...retry()]));
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ id: "root", startedAt: 1_000, state: "working" });
    expect(goals[0]!.rows.map((r) => [r.id, r.parentId, r.revisions, r.replacedBy])).toEqual([
      ["root", undefined, 0, undefined], ["banner", "root", 0, "banner-2"], ["posts", "root", 0, undefined], ["banner-2", "root", 1, undefined],
    ]);
    expect(goals[0]!.rows[0]).toMatchObject({ scope: "Run the campaign" });
    expect(goals[0]!.rows[3]).toMatchObject({ handedBy: { botId: "atlas" }, needs: ["posts"] });
  });

  it("stay open until every one of them ended, and end with the newest", () => {
    const [open] = officeWork(input([...campaign(), ...retry("completed")])).goals;
    expect(open!.finishedAt).toBeUndefined();
    expect(open!.rows[0]!.state).toBe("waiting");
    const ended = [...campaign(), ...retry("completed")].map((r) => ({ ...r, status: r.status === "failed" ? r.status : "completed" as const, finishedAt: r.finishedAt ?? 1_500 }));
    expect(officeWork(input(ended)).goals[0]).toMatchObject({ id: "root", state: "done", startedAt: 1_000, finishedAt: 2_900 });
  });

  it("let the one that waits on the person speak for the lead", () => {
    const rows = [row("root", { status: "needs_input", question: "Which budget?" }), row("aside", { status: "running", createdAt: 2_000 })];
    expect(officeWork(input(rows)).goals).toMatchObject([{ id: "root", state: "needs-you", rows: [{ id: "root", question: "Which budget?" }] }]);
  });

  it("read the lead's plan from the oldest one still open, never one that ended before", () => {
    const planOf: OfficeWorkInput["planOf"] = (_, from) => ({ steps: [{ text: `Since ${from}`, state: "doing" }], done: 0, total: 1 });
    const from = (rows: Assignment[]) => officeWork(input(rows, { planOf })).goals[0]!.plan!.steps[0]!.text;
    expect(from([...campaign(), ...retry()])).toBe("Since 1000");
    expect(from([...campaign().map((r) => r.id === "root" ? { ...r, status: "completed" as const, finishedAt: 1_300 } : r), ...retry()])).toBe("Since 2000");
  });

  it("are separate goals in separate conversations or under separate leads", () => {
    const rows = [row("a", { threadId: "t-a" }), row("b", { threadId: "t-b" }), row("c", { threadId: "t-b", botId: "scout" })];
    expect(officeWork(input(rows)).goals).toHaveLength(3);
  });

  it("still only count what the reader may not open, from whichever request it came", () => {
    const view = officeWork(input([...campaign(), ...retry()], { visible: (threadId) => threadId !== "t-writer" }));
    expect(view.goals[0]).toMatchObject({ hidden: 2 });
    expect(view.goals[0]!.rows.map((r) => r.id)).toEqual(["root", "posts"]);
    for (const secret of ["banner", "Writer", "t-writer"]) expect(JSON.stringify(view)).not.toContain(secret);
  });
});

describe("a workflow run", () => {
  const plan = { steps: [{ text: "Check Jira", state: "done" as const }, { text: "Plan", state: "doing" as const }], done: 1, total: 2 };
  const workflowOf = (threadId: string) => threadId === "t-atlas" ? { id: "wf-1", name: "Daily check", runId: "wfr-1", plan } : undefined;
  const scheduled = (id: string, patch: Parameters<typeof row>[1]) => row(id, { origin: { kind: "outside", source: "chat" }, ...patch });

  it("is one goal even when a schedule started it, links to its run and shows its boxes as the plan", () => {
    const rows = [
      scheduled("box-1", { status: "completed", brief: "Check Jira", result: "ok", finishedAt: 1_500 }),
      scheduled("box-2", { status: "running", brief: "Plan", createdAt: 2_000 }),
    ];
    const { goals, singles } = officeWork(input(rows, { workflowOf, planOf: () => ({ steps: [{ text: "a reply's own plan", state: "doing" }], done: 0, total: 1 }) }));
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ id: "box-1", title: "Relaunch the website", state: "working", plan, workflow: { id: "wf-1", name: "Daily check", runId: "wfr-1" } });
    expect(singles).toEqual([]);
  });

  it("leaves other conversations as they were", () => {
    const rows = [scheduled("other", { botId: "writer", status: "running" })];
    expect(officeWork(input(rows, { workflowOf })).goals).toEqual([]);
  });
});

describe("a read too long to list whole", () => {
  const finished = (id: string, createdAt: number, helpers = 1) => [
    row(id, { rootId: id, status: "completed", createdAt, finishedAt: createdAt + 10, threadId: `t-${id}` }),
    ...Array.from({ length: helpers }, (_, i) => ({ ...row(`${id}-h${i}`, { parentId: id, botId: "scout", status: "completed", createdAt: createdAt + 1, finishedAt: createdAt + 5 }), rootId: id })),
  ];

  it("lets finished goals give way to an open one, and keeps the newest first", () => {
    const rows = [row("old", { createdAt: 500 }), ...Array.from({ length: 25 }, (_, i) => finished(`f${i}`, 1_000 + i * 20)).flat()];
    const { goals, moreGoals } = officeWork(input(rows));
    expect(goals).toHaveLength(20);
    expect(goals[0]!.id).toBe("f24");
    expect(goals.at(-1)!.id).toBe("old");
    expect(moreGoals).toBe(6);
  });

  it("stops at a number of rows and counts the goals past it, but never those the reader may not open", () => {
    const rows = [...finished("a", 1_000, 400), ...finished("b", 2_000, 400), ...finished("c", 3_000, 400), ...finished("private", 4_000, 1)];
    const { goals, moreGoals } = officeWork(input(rows, { visible: (threadId) => threadId !== "t-private" }));
    expect(goals.map((goal) => goal.id)).toEqual(["c", "b"]);
    expect(goals.reduce((sum, goal) => sum + goal.rows.length, 0)).toBeLessThanOrEqual(ROWS_PER_READ);
    expect(moreGoals).toBe(1);
  });

  it("keeps the lead's row in a goal with too many rows, and names no row it left out", () => {
    const rows = finished("big", 1_000, 700).map((each, i) => i === 700 ? { ...each, needs: ["big-h0", "big-h698"] } : each);
    const [goal] = officeWork(input(rows)).goals;
    expect(goal!.rows).toHaveLength(500);
    expect(goal!.rows[0]!.id).toBe("big");
    expect(goal!.rows.at(-1)!.needs).toEqual(["big-h698"]);
    expect(goal!.rows.at(-1)).not.toHaveProperty("hiddenNeeds");
  });
});

describe("what a row says about its work", () => {
  const departments: Record<string, string> = { atlas: " Studio ", writer: "Marketing", scout: "Studio", payroll: "Payroll office" };
  const departmentOf = (botId: string) => departments[botId];

  it("names its department, who handed it out, the whole request, what finishes it, its files and when it last moved", () => {
    const rows = tree().map((r) => r.id === "as-scout" ? { ...r, doneWhen: " Every link opens ", evidence: { filesChanged: ["sites.md"] }, lastActivityAt: 1_880 } : r);
    const [goal] = officeWork(input(rows, { departmentOf })).goals;
    expect(goal!.departments).toEqual(["Studio", "Marketing", "Payroll office"]);
    expect(goal!.rows[2]).toMatchObject({
      department: "Studio", parentId: "root", handedBy: { botId: "atlas", name: "Atlas" }, scope: "List 5 competitor sites\nwith links",
      doneWhen: "Every link opens", files: ["sites.md"], lastActivityAt: 1_880, revisions: 0,
    });
    expect(goal!.rows[0]).not.toHaveProperty("parentId");
    expect(goal!.rows[0]).not.toHaveProperty("handedBy");
    expect(officeWork(input(tree())).goals[0]!.departments).toEqual([""]);
  });

  it("bounds the request, the finishing line and the list of files", () => {
    const rows = [row("root", { brief: "x".repeat(9_000), doneWhen: "y".repeat(3_000), evidence: { filesChanged: Array.from({ length: 80 }, (_, i) => `f${i}`) } })];
    const [described] = officeWork(input(rows)).goals[0]!.rows;
    expect([described!.scope!.length, described!.doneWhen!.length, described!.files!.length]).toEqual([4_000, 1_000, 50]);
  });

  it("carries the plan written between its own start and end; one still queued or never started has none", () => {
    const asked: Array<[string, number, number | undefined, string | undefined]> = [];
    const planOf: OfficeWorkInput["planOf"] = (threadId, from, until, botId) => { asked.push([threadId, from, until, botId]); return { steps: [{ text: threadId, state: "todo" }], done: 0, total: 1 }; };
    const rows = [
      row("root", { status: "waiting" }),
      row("open", { parentId: "root", threadId: "t-open", createdAt: 1_100, startedAt: 1_150 }),
      row("again", { parentId: "root", threadId: "t-again", createdAt: 1_100, startedAt: 1_700, executions: 2 }),
      row("ended", { parentId: "root", threadId: "t-ended", status: "completed", createdAt: 1_100, startedAt: 1_200, finishedAt: 1_300 }),
      row("queued", { parentId: "root", threadId: "t-queued", status: "queued", executions: 0 }),
      row("dropped", { parentId: "root", threadId: "t-dropped", status: "cancelled", executions: 0, finishedAt: 1_400 }),
      row("roomy", { parentId: "root", status: "running", assignee: { botId: "scout", destination: { kind: "room_thread", threadId: "t-room", groupId: "g" } } }),
    ];
    const byId = new Map(officeWork(input(rows, { planOf })).goals[0]!.rows.map((r) => [r.id, r]));
    expect(byId.get("ended")!.plan!.steps[0]!.text).toBe("t-ended");
    expect(byId.get("queued")).not.toHaveProperty("plan");
    expect(byId.get("dropped")).not.toHaveProperty("plan");
    expect(asked).toContainEqual(["t-open", 1_150, undefined, undefined]);
    expect(asked).toContainEqual(["t-again", 1_100, undefined, undefined]);
    expect(asked).toContainEqual(["t-ended", 1_200, 1_300, undefined]);
    expect(asked).toContainEqual(["t-room", 1_000, undefined, "scout"]);
  });

  it("says how often it was sent back and what replaced it", () => {
    const rows = [row("root", { status: "waiting" }),
      row("w1", { parentId: "root", botId: "writer", status: "failed", createdAt: 1_100 }),
      row("w2", { parentId: "root", botId: "writer", rework: true, createdAt: 1_200 })];
    expect(officeWork(input(rows)).goals[0]!.rows.slice(1)).toMatchObject([{ id: "w1", revisions: 0, replacedBy: "w2" }, { id: "w2", revisions: 1 }]);
  });

  it("carries its review, names the fix a sent-back row is replaced by, and never reviews stopped work", () => {
    const sentBack = { state: "sent-back" as const, by: { botId: "qa", name: "QA" }, at: 1_500, reason: "Broken link" };
    const reviews: Record<string, typeof sentBack> = { w1: sentBack, w2: sentBack, gone: sentBack, stopped: sentBack };
    const fixes: Record<string, string> = { w1: "w2", gone: "not-listed" };
    const rows = [row("root", { status: "waiting" }),
      row("w1", { parentId: "root", botId: "writer", status: "completed", createdAt: 1_100, finishedAt: 1_400 }),
      row("w2", { parentId: "root", botId: "writer", rework: true, createdAt: 1_200 }),
      row("gone", { parentId: "root", botId: "scout", status: "completed", createdAt: 1_250 }),
      row("stopped", { parentId: "root", botId: "payroll", status: "cancelled", createdAt: 1_300 })];
    const shown = officeWork(input(rows, { reviewOf: (id) => reviews[id], fixOf: (id) => fixes[id] })).goals[0]!.rows;
    const byId = Object.fromEntries(shown.map((r) => [r.id, r]));
    expect(byId.w1).toMatchObject({ revisions: 0, replacedBy: "w2", review: sentBack });
    expect(byId.w2).toMatchObject({ revisions: 1, review: sentBack });
    expect(byId.gone!.replacedBy).toBeUndefined();
    expect(byId.stopped!.review).toBeUndefined();
    expect(byId.root!.review).toBeUndefined();
  });

  it("puts a check asked again in the QA conversation under the checked work, in place of the check that failed", () => {
    const rows = [row("root", { status: "waiting" }),
      row("w1", { parentId: "root", botId: "writer", status: "completed", createdAt: 1_100, finishedAt: 1_400 }),
      row("check", { parentId: "w1", botId: "qa", threadId: "t-qa-w1", status: "failed", brief: "Check the About page", createdAt: 1_500, finishedAt: 1_600 }),
      row("again", { botId: "qa", threadId: "t-qa-w1", status: "running", brief: "Please check this again", createdAt: 2_000 }),
      row("chat", { botId: "qa", threadId: "t-qa-other", status: "completed", createdAt: 2_100, finishedAt: 2_200 })];
    const checkOf = (r: Assignment) => (r.assignee.destination.threadId === "t-qa-w1" ? "w1" : undefined);
    const { goals } = officeWork(input(rows, { checkOf }));
    expect(goals).toHaveLength(1);
    expect(goals[0]!.rows.map((r) => [r.id, r.parentId, r.replacedBy])).toEqual([
      ["root", undefined, undefined], ["w1", "root", undefined], ["check", "w1", "again"], ["again", "w1", undefined],
    ]);
    expect(goals[0]!.rows.find((r) => r.id === "again")).toMatchObject({ state: "working", revisions: 1 });
  });

  it("is titled by the request, never by the note FreeRaven opens a retried, bot's, routine's or relayed request with", () => {
    const retry = `${AUTO_RETRY_LEAD}, once, before telling Clive, your Chief of Staff, that this thread's last run failed. Continue the request above from where it stopped and finish it.]`;
    const rows = [row("root", { status: "waiting" }),
      row("w1", { parentId: "root", botId: "writer", status: "completed", createdAt: 1_100, finishedAt: 1_400 }),
      row("check", { parentId: "w1", botId: "qa", threadId: "t-qa-w1", status: "failed", brief: "Check the About page", createdAt: 1_500, finishedAt: 1_600 }),
      row("retry", { botId: "qa", threadId: "t-qa-w1", status: "running", brief: retry, createdAt: 2_000 }),
      row("bot", { parentId: "root", botId: "scout", brief: `${fromNote(botWho("Atlas"), "assignment as_1 for the user", AUTHORITY.behalf)}\nList five competitor sites`, createdAt: 2_100 }),
      row("routine", { parentId: "root", botId: "payroll", brief: `${fromNote(routineWho("Payday"), "run, asked at 09:00", AUTHORITY.info)}\nCheck the salaries`, createdAt: 2_200 })];
    const checkOf = (r: Assignment) => (r.assignee.destination.threadId === "t-qa-w1" ? "w1" : undefined);
    const tasks = Object.fromEntries(officeWork(input(rows, { checkOf })).goals[0]!.rows.map((r) => [r.id, r.task]));
    expect(tasks).toMatchObject({ retry: "Check the About page", bot: "List five competitor sites", routine: "Check the salaries" });

    const relayed = row("relayed", { botId: "writer", threadId: "t-relay", brief: `${fromNote(relayedWho("Ben"), "message", AUTHORITY.info)}\nDraft the launch post`, createdAt: 3_000 });
    const handed = row("handed", { parentId: "relayed", rootId: "relayed", botId: "scout", createdAt: 3_100 });
    const [goal] = officeWork(input([relayed, handed])).goals;
    expect(goal).toMatchObject({ id: "relayed", title: "Draft the launch post" });
    expect(goal!.rows[0]!.task).toBe("Draft the launch post");
  });

  it("says since when it has not moved, and which rows the goal is stuck on, until the goal ends", () => {
    const rows = tree().map((r) => r.id === "as-payroll" ? { ...r, lastActivityAt: 1_350 } : r.id === "as-writer" ? { ...r, lastActivityAt: 1_700 } : r);
    const [goal] = officeWork(input(rows)).goals;
    expect(goal!.rows.map((r) => [r.id, r.stateSince])).toEqual([["root", 1_000], ["as-writer", 1_700], ["as-scout", 1_900], ["as-payroll", 1_350]]);
    expect(goal!.blocking).toEqual(["root", "as-payroll"]);
    const ended = rows.map((r) => r.id === "root" ? { ...r, status: "completed" as const, finishedAt: 2_000 } : r);
    expect(officeWork(input(ended)).goals[0]).not.toHaveProperty("blocking");
  });

  it("reads a conversation only for a row that waits on the person, and offers its card", () => {
    const read: string[] = [];
    const card = { id: "m1", parentId: null, at: 1_400, role: "bot", kind: "options", card: { title: "Q", subtitle: "Which budget?", options: ["Small", "Big"], requestId: "r1", requestType: "question" } } as Message;
    const pathOf = (threadId: string) => { read.push(threadId); return [card]; };
    const [goal] = officeWork(input(tree(), { pathOf })).goals;
    expect(read).toEqual(["t-payroll"]);
    expect(goal!.rows[3]!.ask).toEqual({ kind: "question", threadId: "t-payroll", requestId: "r1", text: "Which budget?", options: ["Small", "Big"], typed: true });
    expect(goal!.rows.filter((r) => r.ask)).toHaveLength(1);
    const kept = officeWork(input(tree(), { pathOf, mayAnswer: () => false })).goals[0]!.rows[3]!.ask;
    expect(kept).toEqual({ kind: "open", threadId: "t-payroll", text: "Which budget?", why: "question" });
  });
});

describe("a row whose conversation the reader may not open", () => {
  const SECRETS = ["Payroll", "payroll", "Which budget?", "Check the salaries", "PRIVATE", "salaries.xlsx"];
  const rows = [
    row("root", { status: "waiting" }),
    row("as-payroll", { parentId: "root", botId: "payroll", status: "failed", brief: "Check the salaries", doneWhen: "PRIVATE done", question: "Which budget?", result: "PRIVATE", evidence: { filesChanged: ["salaries.xlsx"] }, createdAt: 1_100, finishedAt: 1_150, needs: ["as-scout"] }),
    row("as-payroll-2", { parentId: "root", botId: "payroll", status: "needs_input", question: "Which budget?", brief: "Check the salaries", rework: true, createdAt: 1_200 }),
    row("as-scout", { parentId: "root", botId: "scout", status: "completed", brief: "List the sites", createdAt: 1_050, finishedAt: 1_090 }),
    row("as-writer", { parentId: "as-payroll", botId: "writer", status: "queued", brief: "Write it up", createdAt: 1_300, needs: ["as-payroll-2", "as-scout", "gone"] }),
  ];

  it("is only counted: no other row names it, its bot, its department, its card or its plan", () => {
    const read: string[] = [];
    const view = officeWork(input(rows, {
      range: "all",
      visible: (threadId) => threadId !== "t-payroll",
      departmentOf: (botId) => botId === "payroll" ? "Payroll office" : "Studio",
      pathOf: (threadId) => { read.push(threadId); return []; },
      planOf: (threadId) => { read.push(threadId); return { steps: [{ text: `Plan of ${threadId}`, state: "doing" }], done: 0, total: 1 }; },
    }));
    const [goal] = view.goals;
    expect(goal).toMatchObject({ hidden: 2, departments: ["Studio"], blocking: ["root"] });
    const writer = goal!.rows.find((r) => r.id === "as-writer")!;
    expect(writer).toMatchObject({ needs: ["as-scout"], hiddenNeeds: 1 });
    expect(writer).not.toHaveProperty("parentId");
    expect(writer).not.toHaveProperty("handedBy");
    expect(read).not.toContain("t-payroll");
    const sent = JSON.stringify(view);
    for (const secret of [...SECRETS, "gone"]) expect(sent).not.toContain(secret);
  });

  it("is not listed as a request done alone either", () => {
    const alone = row("solo", { botId: "payroll", status: "completed", finishedAt: 1_500, result: "PRIVATE", brief: "Check the salaries" });
    expect(officeWork(input([alone])).singles).toHaveLength(1);
    const view = officeWork(input([alone], { visible: () => false }));
    expect(view.singles).toEqual([]);
    for (const secret of SECRETS) expect(JSON.stringify(view)).not.toContain(secret);
  });
});

describe("requests one bot did alone", () => {
  const done = (id: string, threadId: string, finishedAt: number, patch: Partial<Assignment> = {}) =>
    row(id, { threadId, status: "completed", createdAt: finishedAt - 10, finishedAt, result: `Result of ${id}`, ...patch });

  it("are the newest per conversation, newest first, without the ones a goal's lead conversation already shows", () => {
    const view = officeWork(input([
      ...tree(), done("in-goal", "t-atlas", 900), done("a1", "t-a", 2_000), done("a2", "t-a", 3_000), done("b1", "t-b", 2_500, { status: "failed" }),
      done("routine", "t-r", 2_600, { origin: { kind: "routine", source: "routine" } }),
    ]));
    expect(view.singles!.map((single) => [single.id, single.state])).toEqual([["a2", "done"], ["b1", "failed"]]);
    expect(view.singles![0]).toMatchObject({ result: "Result of a2", department: "", scope: "Relaunch our website before Friday" });
  });

  it("are bounded", () => {
    const rows = Array.from({ length: 130 }, (_, i) => done(`s${i}`, `t-${i}`, 2_000 + i));
    expect(officeWork(input(rows)).singles).toHaveLength(20);
    expect(officeWork(input(rows, { range: "all" })).singles).toHaveLength(100);
  });
});

describe("a row's state", () => {
  it("puts what waits on the person first, and an approval a running turn waits on with it", () => {
    expect(officeRowState({ status: "needs_input" }, undefined)).toBe("needs-you");
    expect(officeRowState({ status: "running" }, "waiting-on-you")).toBe("needs-you");
    expect(officeRowState({ status: "running" }, "working")).toBe("working");
    expect(officeRowState({ status: "resume" }, undefined)).toBe("working");
    expect(officeRowState({ status: "queued" }, undefined)).toBe("waiting");
    expect(officeRowState({ status: "waiting" }, undefined)).toBe("waiting");
    expect(officeRowState({ status: "completed" }, undefined)).toBe("done");
    expect(officeRowState({ status: "failed" }, undefined)).toBe("failed");
    expect(officeRowState({ status: "cancelled" }, undefined)).toBe("stopped");
  });
});
