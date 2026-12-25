import { expect, it } from "vitest";

import type { OfficeWorkView } from "../../../shared/office-work";
import { goal, NOW, officeWorkFixture, row } from "./office-work-fixture";
import { boardColumns } from "./work-board";

const MIN = 60_000;
const columns = (view: Pick<OfficeWorkView, "goals" | "singles">, department: string | null = null, now = NOW) =>
  Object.fromEntries(boardColumns(view.goals, view.singles ?? [], department, now).map(({ id, cards }) => [id, cards.map(({ row: each }) => each.id)]));

it("puts every row in one of four columns, and leaves out what was sent again", () => {
  expect(columns(officeWorkFixture())).toEqual({
    attention: ["sound", "post", "banner", "saves-2"], working: ["level2"], waiting: ["test"], finished: ["art", "level1", "alone"],
  });
});

it("shows one department's rows alone, and keeps empty columns", () => {
  expect(columns({ goals: officeWorkFixture().goals.slice(2) }, "Game development")).toEqual({ attention: [], working: [], waiting: [], finished: ["art"] });
});

it("orders a column by what presses, then the newest, whatever the bots are doing between reads", () => {
  const rows = [
    row("g", { state: "waiting" }),
    row("old", { startedAt: NOW - 50 * MIN }), row("new", { startedAt: NOW - 5 * MIN }),
    row("broken", { state: "failed", finishedAt: NOW - MIN }), row("asked", { state: "needs-you", startedAt: NOW - 40 * MIN }),
    row("late", { state: "done", finishedAt: NOW - 2 * MIN }), row("early", { state: "done", finishedAt: NOW - 30 * MIN }),
  ];
  const before = columns({ goals: [goal("g", "Goal", rows)] });
  expect(before).toEqual({ attention: ["asked", "broken"], working: ["new", "old"], waiting: [], finished: ["late", "early"] });
  const busier = rows.map((each) => each.id === "old" ? { ...each, lastActivityAt: NOW + 2_000 } : each);
  expect(columns({ goals: [goal("g", "Goal", busier)] }, null, NOW + 3_000)).toEqual(before);
});

it("gives a card its goal, and none to a single task", () => {
  const { goals, singles } = officeWorkFixture();
  const finished = boardColumns(goals, singles!, null, NOW)[3]!.cards;
  expect(finished.map((card) => card.goal?.title)).toEqual(["Spring campaign", "Build Space Runner", undefined]);
});
