import { describe, expect, it } from "vitest";
import type { OfficeWorkView } from "../../../shared/office-work";
import { goal, NOW, officeWorkFixture, plan, row } from "./office-work-fixture";
import { buttonRows, cardHeight, CARD_PART } from "./team-map-card";
import { spokeWork } from "./team-map-spokes";
import { botWork, MAX_GOAL_LINES, RECENT_FAILURE_MS, rowsByBot } from "./team-map-work";

const view = (...goals: OfficeWorkView["goals"]): OfficeWorkView => ({ now: NOW, goals });
const workOf = (from: OfficeWorkView, id: string, chiefOfStaff = false) => botWork({ id, chiefOfStaff }, from, rowsByBot(from).get(id));
const taskOf = (from: OfficeWorkView, id: string) => {
  const work = workOf(from, id);
  if (work?.kind !== "task") throw new Error(`${id} has no task card`);
  return work;
};

describe("what a bot's card shows", () => {
  it("picks the most pressing current row and counts the others", () => {
    const states = [
      row("w", { botId: "ana", state: "waiting" }), row("r", { botId: "ana" }), row("q", { botId: "ana", lastActivityAt: NOW - 12 * 60_000 }),
      row("f", { botId: "ana", state: "failed", finishedAt: NOW - 1_000 }), row("n", { botId: "ana", state: "needs-you" }), row("d", { botId: "ana", state: "done" }),
    ];
    const order = ["n", "f", "q", "r", "w"];
    order.forEach((id, index) => {
      const left = states.filter((each) => each.id === "d" || order.indexOf(each.id) >= index);
      expect(taskOf(view(goal("g", "Goal", left)), "ana")).toMatchObject({ row: { id }, more: order.length - index - 1 });
    });
  });

  it("leaves out finished work, failures that were sent again and failures that are history", () => {
    const old = goal("old", "Old", [row("old", { botId: "ana", state: "failed", finishedAt: NOW - RECENT_FAILURE_MS - 1 })], { state: "failed", finishedAt: NOW - RECENT_FAILURE_MS });
    expect(workOf(view(old), "ana")).toBeUndefined();
    expect(taskOf(officeWorkFixture(), "coder").row.id).toBe("saves-2");
    expect(workOf(officeWorkFixture(), "analyst")).toBeUndefined();
    expect(workOf(officeWorkFixture(), "nobody")).toBeUndefined();
  });

  it("says a stuck row holds others up, and offers buttons only where they settle something", () => {
    const fixture = officeWorkFixture();
    expect(taskOf(fixture, "audio")).toMatchObject({ holding: 1, answerable: true });
    expect(taskOf(fixture, "builder")).toMatchObject({ holding: 0, answerable: false });
    expect(taskOf(fixture, "designer")).toMatchObject({ status: "failed", answerable: true });
  });

  it("lists a Chief's open goals with their step, progress and questions", () => {
    const chief = workOf(officeWorkFixture(), "rex", true);
    expect(chief).toMatchObject({ kind: "goals", total: 2, more: 0, lines: [
      { rowId: "space", step: "Build level 2 and the sounds", done: 3, total: 6, needsYou: 1 },
      { rowId: "bugs", needsYou: 0 },
    ] });
    expect(workOf(officeWorkFixture(), "rex")).toMatchObject({ kind: "task" });
  });

  it("keeps a Chief's card to a few goals, never leaving out one that asks, and counts the rest with its other rows", () => {
    const goals = Array.from({ length: 6 }, (_, index) => goal(`g${index}`, `Goal ${index}`, [row(`g${index}`, { botId: "rex", state: index === 5 ? "needs-you" : "working" })]));
    const other = goal("else", "Else", [row("else", { botId: "maya" }), row("extra", { botId: "rex" })]);
    const work = workOf(view(...goals, other), "rex", true);
    if (work?.kind !== "goals") throw new Error("no goals card");
    expect(work.lines).toHaveLength(MAX_GOAL_LINES);
    expect(work.lines.map((line) => line.goal.id)).toEqual(["g0", "g1", "g2", "g5"]);
    expect(work.more).toBe(3);
  });

  it("shows a Chief without open goals its own most pressing row", () => {
    expect(workOf(view(goal("else", "Else", [row("else", { botId: "maya" }), row("extra", { botId: "rex", plan: plan(1, "a", "b") })])), "rex", true)).toMatchObject({ kind: "task", row: { id: "extra" } });
  });
});

describe("card heights", () => {
  it("adds up the parts a card draws", () => {
    const short = cardHeight({ kind: "task", lines: 1, holding: false, buttonRows: 0 });
    expect(cardHeight({ kind: "plain" })).toBe(126);
    expect(cardHeight({ kind: "task", lines: 2, holding: true, buttonRows: 2 }) - short).toBe(CARD_PART.line + CARD_PART.holding + CARD_PART.buttons * 2);
    expect(cardHeight({ kind: "goals", goals: 3, more: false }) - cardHeight({ kind: "goals", goals: 1, more: false })).toBe(CARD_PART.goal * 2);
  });

  it("gives buttons with long words a line of their own", () => {
    expect(buttonRows([], 210)).toBe(0);
    expect(buttonRows(["Yes", "No"], 210)).toBe(1);
    expect(buttonRows(["Use the shorter sound everywhere", "Keep the longer one for now"], 210)).toBe(2);
    expect(buttonRows(["短いほうの音を使います", "長いほうの音を使います"], 210)).toBe(2);
  });
});

describe("the line between a Chief and a member", () => {
  const rows = rowsByBot(officeWorkFixture());
  it("carries the work that Chief handed over, in its state's tone", () => {
    expect(spokeWork("rex", "audio", rows.get("audio"))).toEqual({ tone: "attention", label: { task: "Make the jump sound" } });
    expect(spokeWork("rex", "coder", rows.get("coder"))).toMatchObject({ tone: "attention" });
    expect(spokeWork("rex", "builder", rows.get("builder"))).toMatchObject({ tone: "working" });
    expect(spokeWork("maya", "designer", rows.get("designer"))).toMatchObject({ tone: "failed" });
    expect(spokeWork("maya", "audio", rows.get("audio"))).toEqual({ tone: "idle" });
  });
  it("shows a live hand-off the reader isn't told the task of", () => {
    expect(spokeWork("rex", "x", undefined, [{ sourceBotId: "rex", targetBotId: "x", state: "queued" }])).toEqual({ tone: "waiting", label: { edge: "queued" } });
    expect(spokeWork("rex", "x", undefined, [{ sourceBotId: "x", targetBotId: "rex", state: "connected" }])).toEqual({ tone: "idle" });
  });
});
