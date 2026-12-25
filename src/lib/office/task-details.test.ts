import { describe, expect, it } from "vitest";

import { findRow } from "./departments";
import { goal, officeWorkFixture, row } from "./office-work-fixture";
import { alsoHas, earlierAttempts, rowPlan, rowRelations, takesTypedAnswer } from "./task-details";
import { draftOf, giveBackDraft, openDrafts, takeDraft, typeDraft } from "./task-details-drafts";

const view = officeWorkFixture();
const at = (id: string) => findRow(view, id)!;
const ids = (rows: Array<{ id: string }>) => rows.map((each) => each.id);

describe("a task's details", () => {
  it("names what it needs, finished or not, what needs it and what it handed out", () => {
    const { row: test, goal: space } = at("test");
    expect(ids(rowRelations(test, space).needsFirst)).toEqual(["level2", "sound"]);
    expect(ids(rowRelations(at("sound").row, space).neededBy)).toEqual(["test"]);
    expect(ids(rowRelations(at("space").row, space).handedTo)).toEqual(["level1", "level2", "sound", "test"]);
    expect(rowRelations(at("alone").row, undefined)).toEqual({ handedTo: [], needsFirst: [], neededBy: [] });
  });
  it("follows a need to the row that took its place", () => {
    const again = goal("g", "Goal", [row("g"), row("old", { parentId: "g", state: "failed", replacedBy: "new" }), row("new", { parentId: "g" }), row("w", { parentId: "g", needs: ["old"] })]);
    expect(ids(rowRelations(again.rows[3]!, again).needsFirst)).toEqual(["new"]);
    expect(ids(rowRelations(again.rows[2]!, again).neededBy)).toEqual(["w"]);
  });
  it("lists the bot's other open rows in every goal", () => {
    expect(ids(alsoHas(at("space").row, view))).toEqual(["bugs"]);
    expect(ids(alsoHas(at("level2").row, view))).toEqual([]);
  });
  it("gives the lead's row the goal's plan", () => {
    const { row: lead, goal: space } = at("space");
    expect(rowPlan({ ...lead, plan: undefined }, space)).toBe(space!.plan);
    expect(rowPlan(at("post").row, at("post").goal)).toBeUndefined();
  });
  it("finds earlier attempts by replacement and by conversation, never the lead's row or a loop", () => {
    expect(ids(earlierAttempts(at("saves-2").row, at("saves-2").goal))).toEqual(["saves-1"]);
    expect(earlierAttempts(at("saves-1").row, at("saves-1").goal)).toEqual([]);
    const same = goal("g", "Goal", [row("g", { botId: "b", threadId: "t" }), row("1", { botId: "b", threadId: "t", replacedBy: "2" }), row("2", { botId: "b", threadId: "x", replacedBy: "1" }), row("3", { botId: "b", threadId: "t" })]);
    expect(ids(earlierAttempts(same.rows[3]!, same))).toEqual(["1"]);
    expect(ids(earlierAttempts(same.rows[1]!, same))).toEqual(["2"]);
  });
  it("takes typed words for a reply or an open question, not for an approval, a sign-in or a room", () => {
    expect(takesTypedAnswer(at("sound").row)).toBe(true);
    expect(takesTypedAnswer(at("post").row)).toBe(false);
    const reply = row("r", { state: "needs-you", ask: { kind: "reply", threadId: "t-r", text: "Which one?" } });
    expect(takesTypedAnswer(reply)).toBe(true);
    expect(takesTypedAnswer({ ...reply, groupId: "room" })).toBe(false);
    expect(takesTypedAnswer({ ...reply, ask: { kind: "open", threadId: "t-r", text: "Sign in", why: "sign-in" } })).toBe(false);
  });
});

describe("typed words", () => {
  it("last while their row is open, and go when another row opens", () => {
    openDrafts("a");
    typeDraft("a", "message", "half a thou");
    openDrafts("a");
    expect(draftOf("a", "message").text).toBe("half a thou");
    openDrafts("b");
    expect(draftOf("a", "message").text).toBe("");
  });
  it("come back when sending failed, before what was typed since, even after another row opened", () => {
    openDrafts("a");
    typeDraft("a", "message", "first");
    expect(takeDraft("a", "message")).toBe("first");
    typeDraft("a", "message", "second");
    giveBackDraft("a", "message", "first", "offline");
    openDrafts("b");
    expect(draftOf("a", "message")).toEqual({ text: "first\nsecond", failed: "offline" });
    takeDraft("a", "message");
    expect(draftOf("a", "message")).toEqual({ text: "" });
  });
});
