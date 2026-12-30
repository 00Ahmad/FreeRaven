import { expect, it } from "vitest";

import type { OfficeWorkView } from "../../../shared/office-work";
import { officeReviewFixture } from "./office-review-fixture";
import { goal, NOW, officeWorkFixture, row } from "./office-work-fixture";
import { chipOf } from "./office-find";
import { approvableHere, approvedTally, boardColumnOf, boardColumns, fixCount, teamHasQa } from "./work-board";

const MIN = 60_000;
const columns = (view: Pick<OfficeWorkView, "goals" | "singles">, department: string | null = null, now = NOW) =>
  Object.fromEntries(boardColumns(view.goals, view.singles ?? [], department, now).map(({ id, cards }) => [id, cards.map(({ row: each }) => each.id)]));

it("puts every row in one of five columns, and leaves out what was sent again", () => {
  expect(columns(officeWorkFixture())).toEqual({
    todo: ["test"], progress: ["sound", "post", "banner", "saves-2", "level2"], done: ["art", "level1", "alone"], qa: [], approved: [],
  });
});

it("moves done work through QA by its review, and puts a fix that was sent back in progress", () => {
  expect(columns(officeReviewFixture())).toEqual({
    todo: ["spring", "hero"], progress: ["sound", "saves-2", "level2"], done: ["menu", "banner", "art"], qa: ["level1"],
    approved: ["post", "credits", "score", "music", "intro"],
  });
});

it("counts every row under the find chip of the column it sits in", () => {
  const rows = [officeWorkFixture(), officeReviewFixture()].flatMap((view) => [...view.goals.flatMap((each) => each.rows), ...(view.singles ?? [])]);
  const OPEN_CHIPS = ["needs-you", "working", "failed"];
  for (const each of rows.filter((candidate) => candidate.replacedBy === undefined)) {
    const column = boardColumnOf(each, NOW);
    const chip = chipOf(each);
    expect({ id: each.id, chip: column === "todo" || column === "progress" ? OPEN_CHIPS.includes(chip!) : chip === column }).toEqual({ id: each.id, chip: true });
  }
});

it("counts approved work against all of it but what was stopped", () => {
  const { goals } = officeReviewFixture();
  expect(approvedTally(boardColumns(goals, [], null, NOW))).toEqual({ approved: 5, total: 13 });
  expect(approvedTally(boardColumns(goals, [], "Marketing", NOW))).toEqual({ approved: 1, total: 3 });
});

it("lets the person approve done work that no QA bot was handed", () => {
  const rows = Object.fromEntries(officeReviewFixture().goals.flatMap((each) => each.rows).map((each) => [each.id, each]));
  expect(["banner", "menu", "level1", "intro", "art", "level2"].filter((id) => approvableHere(rows[id]!))).toEqual(["banner"]);
});

it("counts the fixes a row is on", () => {
  const space = officeReviewFixture().goals[0]!;
  expect(fixCount(space.rows.find((each) => each.id === "saves-2")!, space)).toBe(1);
});

it("finds a QA bot by its role or its name, in the department on screen", () => {
  const sections = [
    { key: "Dev", chiefs: [{ name: "Lead" }], members: [{ name: "Checker", title: "QA & Verification" }] },
    { key: "Marketing", chiefs: [{ name: "Maya" }], members: [{ name: "Designer", title: "Designer" }] },
  ];
  expect([teamHasQa(sections, "Dev"), teamHasQa(sections, "Marketing"), teamHasQa(sections, null)]).toEqual([true, false, true]);
});

it("shows one department's rows alone, and keeps empty columns", () => {
  expect(columns({ goals: officeWorkFixture().goals.slice(2) }, "Game development")).toEqual({ todo: [], progress: [], done: ["art"], qa: [], approved: [] });
});

it("orders a column by what presses, then the newest, whatever the bots are doing between reads", () => {
  const rows = [
    row("g", { state: "waiting" }),
    row("old", { startedAt: NOW - 50 * MIN }), row("new", { startedAt: NOW - 5 * MIN }),
    row("broken", { state: "failed", finishedAt: NOW - MIN }), row("asked", { state: "needs-you", startedAt: NOW - 40 * MIN }),
    row("late", { state: "done", finishedAt: NOW - 2 * MIN }), row("early", { state: "done", finishedAt: NOW - 30 * MIN }),
  ];
  const before = columns({ goals: [goal("g", "Goal", rows)] });
  expect(before).toEqual({ todo: [], progress: ["asked", "broken", "new", "old"], done: ["late", "early"], qa: [], approved: [] });
  const busier = rows.map((each) => each.id === "old" ? { ...each, lastActivityAt: NOW + 2_000 } : each);
  expect(columns({ goals: [goal("g", "Goal", busier)] }, null, NOW + 3_000)).toEqual(before);
});

it("gives a card its goal, and none to a single task", () => {
  const { goals, singles } = officeWorkFixture();
  const finished = boardColumns(goals, singles!, null, NOW)[2]!.cards;
  expect(finished.map((card) => card.goal?.title)).toEqual(["Spring campaign", "Build Space Runner", undefined]);
});
