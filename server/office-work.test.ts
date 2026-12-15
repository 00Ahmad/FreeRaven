import { describe, expect, it } from "vitest";

import type { OfficePlan } from "../shared/office-work.ts";
import { OFFICE_WINDOW_MS, officeRowState, officeWork, type OfficeWorkInput } from "./office-work.ts";
import type { Assignment } from "./runtime/types.ts";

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
    const rows = Array.from({ length: 25 }, (_, i) => row(`g${i}`, { createdAt: 1_000 + i }));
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
    expect(asked).toEqual([["t-atlas", 1_000, undefined], ["t-atlas", 1_000, 2_000]]);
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

  it("covers a day", () => {
    expect(OFFICE_WINDOW_MS).toBe(86_400_000);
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
