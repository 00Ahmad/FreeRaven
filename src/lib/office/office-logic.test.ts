import { describe, expect, it } from "vitest";

import { answerAction } from "./answer";
import { departmentsAsking, departmentSummaries, findRow, goalsIn, shownDepartment, singlesIn } from "./departments";
import { heldUpBy, neededBy, openNeeds } from "./dependencies";
import { NOW, officeWorkFixture, plan, row } from "./office-work-fixture";
import { messageAction, stopRow, tryAgainAction } from "./row-actions";
import { currentStep, needsAttention, QUIET_AFTER_MS, quietMs, rowStatus } from "./status";

const view = officeWorkFixture();
const at = (id: string) => findRow(view, id)!;
const sections = [{ key: "Game development", name: "Game development", bots: 5 }, { key: "Marketing", name: "Marketing", bots: 4 }];

describe("status", () => {
  it("is quiet only while a turn runs and shows nothing for the whole time", () => {
    expect(quietMs(row("a", { lastActivityAt: NOW - QUIET_AFTER_MS }), NOW)).toBe(QUIET_AFTER_MS);
    expect(rowStatus(row("a", { lastActivityAt: NOW - QUIET_AFTER_MS + 1 }), NOW)).toBe("working");
    expect(rowStatus(row("a", { state: "waiting", lastActivityAt: 0 }), NOW)).toBe("waiting");
    expect(rowStatus(row("a", { lastActivityAt: undefined }), NOW)).toBe("working");
  });
  it("asks for attention for a question, a failure and a quiet bot, never for a failure that was sent again", () => {
    expect(view.goals.flatMap((goal) => goal.rows).filter((each) => needsAttention(each, NOW)).map((each) => each.id)).toEqual(["sound", "saves-2", "banner", "post"]);
  });
  it("names the step under way, else the first one left", () => {
    expect(currentStep(plan(2, "a", "b", "c"))).toEqual({ step: 3, total: 3, text: "c" });
    expect(currentStep({ steps: [{ text: "a", state: "done" }, { text: "b", state: "todo" }], done: 1, total: 2 })?.text).toBe("b");
    expect(currentStep(plan(1, "a"))).toBeUndefined();
    expect(currentStep(undefined)).toBeUndefined();
  });
});

describe("dependencies", () => {
  const rows = at("test").goal!.rows;
  it("follows what a row waits for and what waits for it", () => {
    expect(openNeeds(at("test").row, rows).map((each) => each.id)).toEqual(["level2", "sound"]);
    expect(neededBy(at("sound").row, rows).map((each) => each.id)).toEqual(["test"]);
    expect(heldUpBy(at("sound").row, rows).map((each) => each.id)).toEqual(["test"]);
    expect(heldUpBy(at("level1").row, rows)).toEqual([]);
  });
  it("counts work held up through other work once, and ends on a circle", () => {
    const a = row("a", { needs: ["c"] }), b = row("b", { needs: ["a"], state: "waiting" }), c = row("c", { needs: ["b", "a"], state: "waiting" });
    expect(heldUpBy(a, [a, b, c]).map((each) => each.id)).toEqual(["b", "c"]);
  });
});

describe("departments", () => {
  it("keeps each department's goals and asks apart", () => {
    expect(goalsIn(view, "Game development").map((goal) => goal.id)).toEqual(["space", "bugs", "spring"]);
    expect(goalsIn(view, "Marketing").map((goal) => goal.id)).toEqual(["spring"]);
    expect(goalsIn(view, null)).toHaveLength(3);
    expect(singlesIn(view, "Game development")).toEqual([]);
    const summaries = departmentSummaries(sections, view);
    expect(summaries.map((each) => [each.goals, each.needsYou])).toEqual([[3, 1], [1, 1]]);
    expect(departmentsAsking(summaries, "Game development").map((each) => each.key)).toEqual(["Marketing"]);
    expect(departmentsAsking(summaries, null)).toEqual([]);
  });
  it("shows the person's pick while it exists, and the only department in use before they pick", () => {
    expect(shownDepartment("Marketing", sections)).toBe("Marketing");
    expect(shownDepartment("Gone", sections)).toBeNull();
    expect(shownDepartment(undefined, sections)).toBeNull();
    expect(shownDepartment(undefined, [...sections.slice(0, 1), { key: "", bots: 0 }])).toBe("Game development");
    expect(shownDepartment(null, sections.slice(0, 1))).toBeNull();
    expect(shownDepartment("", [{ key: "", bots: 0 }, sections[0]!])).toBe("");
  });
});

describe("answers and actions", () => {
  const question = at("sound").row, approval = at("post").row;
  it("answers by the ids the server gave, never by a chat message", () => {
    expect(answerAction(question.ask!, question, { kind: "option", text: "Yes" })).toMatchObject({ type: "decideRequest", threadId: "t-sound", requestId: "ask-sound", behavior: "answer", message: "Yes" });
    expect(answerAction(question.ask!, question, { kind: "typed", text: " Shorter still " })).toMatchObject({ behavior: "answer", message: "Shorter still" });
    expect(answerAction(approval.ask!, approval, { kind: "deny" })).toMatchObject({ type: "decideRequest", requestId: "ask-post", behavior: "deny" });
  });
  it("refuses an answer the ask can't take", () => {
    expect(answerAction(question.ask!, question, { kind: "option", text: "Maybe" })).toBeUndefined();
    expect(answerAction(question.ask!, question, { kind: "allow" })).toBeUndefined();
    expect(answerAction({ ...question.ask!, typed: false } as typeof question.ask & object, question, { kind: "typed", text: "x" })).toBeUndefined();
    expect(answerAction(approval.ask!, approval, { kind: "typed", text: "yes" })).toBeUndefined();
    expect(answerAction({ kind: "open", threadId: "t", text: "Key", why: "password" }, question, { kind: "typed", text: "secret" })).toBeUndefined();
  });
  it("answers a question asked in words with a message in that conversation", () => {
    const ask = { kind: "reply", threadId: "t-x", text: "Which one?" } as const;
    expect(answerAction(ask, question, { kind: "typed", text: "The first" })).toEqual({ type: "send", botId: "audio", threadId: "t-x", text: "The first" });
    expect(answerAction(ask, { ...question, groupId: "room" }, { kind: "typed", text: "The first" })).toBeUndefined();
    expect(messageAction(question, "  ")).toBeUndefined();
  });
  it("stops a hand-off through the goal's conversation and the goal's own turn as its chat does", () => {
    const { goal } = at("level2");
    expect(stopRow(at("level2").row, goal)).toEqual({ via: "handoff", path: "/api/threads/t-space/job/level2/stop" });
    expect(stopRow(at("space").row, goal)).toMatchObject({ via: "turn", action: { type: "interrupt", botId: "rex", threadId: "t-space" } });
    expect(stopRow(at("level1").row, goal)).toBeUndefined();
    expect(stopRow({ ...at("level2").row, groupId: "room" }, goal)).toBeUndefined();
  });
  it("asks whoever handed the work out for another try, once", () => {
    expect(tryAgainAction(at("banner").row, at("banner").goal, "Again")).toEqual({ type: "send", botId: "maya", threadId: "t-spring", text: "Again" });
    expect(tryAgainAction(at("saves-1").row, at("saves-1").goal, "Again")).toBeUndefined();
    expect(tryAgainAction(at("level2").row, at("level2").goal, "Again")).toBeUndefined();
  });
});
