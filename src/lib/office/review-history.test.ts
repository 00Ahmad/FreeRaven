import { describe, expect, it } from "vitest";

import type { OfficeGoal } from "../../../shared/office-work";
import { officeReviewFixture } from "./office-review-fixture";
import { NOW } from "./office-work-fixture";
import { reviewHistory } from "./review-history";

const game = (): OfficeGoal => officeReviewFixture().goals[0]!;
const rowOf = (goal: OfficeGoal, id: string) => goal.rows.find((each) => each.id === id)!;
const kinds = (goal: OfficeGoal, id: string) => reviewHistory(rowOf(goal, id), goal).map((event) => event.kind);

describe("reviewHistory", () => {
  it("lists a fix's earlier attempt and why it went back", () => {
    const goal = game();
    const events = reviewHistory(rowOf(goal, "saves-2"), goal);
    expect(events.map((event) => [event.kind, event.rowId])).toEqual([["done", "saves-1"], ["sentBack", "saves-1"]]);
    expect(events[1]!.reason).toMatch(/save is lost/);
  });

  it("follows a fix that finished again into its new check", () => {
    const goal = game();
    Object.assign(rowOf(goal, "saves-2"), { state: "done", finishedAt: NOW - 3 * 60_000, review: { state: "checking", by: { botId: "qa", name: "QA" }, at: NOW - 60_000 } });
    expect(kinds(goal, "saves-2")).toEqual(["done", "sentBack", "doneAgain", "checking"]);
  });

  it("shows waiting, checking and approved checks on one done row", () => {
    const goal = game();
    expect(kinds(goal, "menu")).toEqual(["done", "waiting"]);
    expect(kinds(goal, "level1")).toEqual(["done", "checking"]);
    expect(reviewHistory(rowOf(goal, "music"), goal).at(-1)).toMatchObject({ kind: "approved", by: { person: true } });
  });

  it("has nothing for open work and only the stop for stopped work", () => {
    const goal = game();
    expect(kinds(goal, "level2")).toEqual([]);
    expect(kinds(goal, "art")).toEqual(["stopped"]);
  });
});
