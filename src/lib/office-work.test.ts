import { describe, expect, it } from "vitest";
import type { OfficeRowState, OfficeWorkRow } from "../../shared/office-work";
import { goalChips, goalProgress, progressShare, workRowAction, workRowDetail, workSections } from "./office-work";

const row = (id: string, state: OfficeRowState, extra: Partial<OfficeWorkRow> = {}): OfficeWorkRow =>
  ({ id, botId: `bot-${id}`, botName: id, threadId: `thread-${id}`, task: `task ${id}`, state, ...extra });
const counts = (patch: Partial<Record<OfficeRowState, number>>): Record<OfficeRowState, number> =>
  ({ "needs-you": 0, working: 0, waiting: 0, done: 0, failed: 0, stopped: 0, ...patch });

describe("workSections", () => {
  it("groups rows as Needs you, Working, Waiting, Failed, Done, keeping order and skipping empty sections", () => {
    const sections = workSections([row("a", "done"), row("b", "working"), row("c", "needs-you"), row("d", "stopped"), row("e", "failed"), row("f", "working")]);
    expect(sections.map((section) => [section.id, section.rows.map((each) => each.id)])).toEqual([
      ["needs-you", ["c"]], ["working", ["b", "f"]], ["failed", ["e"]], ["done", ["a", "d"]],
    ]);
  });
  it("is empty for no rows", () => expect(workSections([])).toEqual([]));
});

describe("goalProgress", () => {
  it("counts the plan's steps when the lead has a plan", () => {
    expect(goalProgress({ plan: { steps: [], done: 2, total: 5 }, rows: [row("a", "done")] })).toEqual({ done: 2, total: 5 });
  });
  it("counts finished rows out of all rows without a plan, or with an empty one", () => {
    const rows = [row("a", "done"), row("b", "working"), row("c", "failed")];
    expect(goalProgress({ rows })).toEqual({ done: 1, total: 3 });
    expect(goalProgress({ plan: { steps: [], done: 0, total: 0 }, rows })).toEqual({ done: 1, total: 3 });
  });
});

it("progressShare is a 0..1 share and 0 for nothing to do", () => {
  expect(progressShare({ done: 1, total: 4 })).toBe(0.25);
  expect(progressShare({ done: 0, total: 0 })).toBe(0);
  expect(progressShare({ done: 5, total: 4 })).toBe(1);
});

it("goalChips lists the non-zero states in page order", () => {
  expect(goalChips(counts({ done: 2, "needs-you": 1, working: 3 }))).toEqual([
    { state: "needs-you", count: 1 }, { state: "working", count: 3 }, { state: "done", count: 2 },
  ]);
});

describe("row actions and details", () => {
  it("answers a question, shows a finished result, and opens everything else, failed included", () => {
    expect(workRowAction(row("a", "needs-you"))).toBe("answer");
    expect(workRowAction(row("a", "done", { result: "ok" }))).toBe("result");
    expect(workRowAction(row("a", "done"))).toBe("open");
    expect(workRowAction(row("a", "failed", { result: "boom" }))).toBe("open");
    expect(workRowAction(row("a", "working"))).toBe("open");
  });
  it("shows the question while it needs you, the result once it ended, and nothing while it runs", () => {
    expect(workRowDetail(row("a", "needs-you", { question: "Which one?" }))).toBe("Which one?");
    expect(workRowDetail(row("a", "done", { result: "Sent" }))).toBe("Sent");
    expect(workRowDetail(row("a", "failed", { result: "No access" }))).toBe("No access");
    expect(workRowDetail(row("a", "working", { result: "partial" }))).toBeUndefined();
  });
});
