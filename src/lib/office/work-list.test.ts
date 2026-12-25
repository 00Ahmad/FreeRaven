import { expect, it } from "vitest";

import type { OfficeWorkRow } from "../../../shared/office-work";
import { setLocale } from "@/lib/i18n";
import { goal, NOW, officeWorkFixture, row } from "./office-work-fixture";
import { goalProgress, goalRows, goalsByDepartment, goalTasks, isSharedGoal, leadDepartment, tasksDone } from "./work-list";

const [game, bugs, campaign] = officeWorkFixture().goals as [ReturnType<typeof goal>, ReturnType<typeof goal>, ReturnType<typeof goal>];
const ids = (rows: readonly OfficeWorkRow[]) => rows.map((each) => each.id);

it("lists open work with the most pressing first and folds what is finished", () => {
  const { live, finished, finishedCounts, statuses } = goalRows(game, null, NOW);
  expect(ids(live)).toEqual(["sound", "level2", "test"]);
  expect(ids(finished)).toEqual(["level1"]);
  expect(finishedCounts).toEqual({ done: 1, stopped: 0, sentAgain: 0 });
  expect(statuses).toEqual([{ status: "needs-you", count: 1 }, { status: "working", count: 1 }, { status: "waiting", count: 1 }, { status: "done", count: 1 }]);
});

it("folds a failure that was sent again and never counts it as failed or as a task", () => {
  const { live, finished, finishedCounts, statuses } = goalRows(bugs, null, NOW);
  expect(ids(live)).toEqual(["saves-2"]);
  expect(ids(finished)).toEqual(["saves-1"]);
  expect(finishedCounts).toEqual({ done: 0, stopped: 0, sentAgain: 1 });
  expect(statuses).toEqual([{ status: "quiet", count: 1 }]);
  expect(tasksDone(goalTasks(bugs))).toEqual({ done: 0, total: 1 });
});

it("measures a goal by its lead's plan, else by its tasks without the lead or a replaced try, and as complete once it ended well", () => {
  const rows = [row("g", { state: "waiting" }), row("old", { state: "failed", replacedBy: "new" }), row("new"), row("other", { state: "done" })];
  const plan = { steps: [], done: 3, total: 6 };
  expect(goalProgress(goal("g", "Goal", rows, { state: "working" }))).toEqual({ done: 1, total: 2 });
  expect(goalProgress(goal("g", "Goal", rows, { state: "working", plan }))).toEqual({ done: 3, total: 6 });
  expect(goalProgress(goal("g", "Goal", rows, { state: "stopped", plan }))).toEqual({ done: 3, total: 6 });
  expect(goalProgress(goal("g", "Goal", rows, { state: "done", plan }))).toEqual({ done: 6, total: 6 });
  expect(goalProgress(goal("g", "Goal", rows, { state: "done" }))).toEqual({ done: 2, total: 2 });
});

it("keeps a failure nobody sent again among the live rows, before quiet and working ones", () => {
  const mixed = goal("g", "Goal", [
    row("g", { state: "waiting" }), row("busy"), row("quiet", { lastActivityAt: 0 }), row("broken", { state: "failed", finishedAt: NOW }), row("ask", { state: "needs-you" }),
  ]);
  expect(ids(goalRows(mixed, null, NOW).live)).toEqual(["ask", "broken", "quiet", "busy"]);
});

it("lists only the shown department's rows of a shared goal and counts the others", () => {
  const seen = goalRows(campaign, "Game development", NOW);
  expect(ids(seen.live)).toEqual([]);
  expect(ids(seen.finished)).toEqual(["art"]);
  expect(seen.finishedCounts).toEqual({ done: 0, stopped: 1, sentAgain: 0 });
  expect(seen.statuses).toEqual([{ status: "stopped", count: 1 }]);
  expect(seen.elsewhere).toBe(2);
  expect(goalRows(campaign, "Marketing", NOW).elsewhere).toBe(1);
  expect(goalRows(campaign, null, NOW).elsewhere).toBe(0);
  expect([isSharedGoal(campaign), leadDepartment(campaign), isSharedGoal(game)]).toEqual([true, "Marketing", false]);
});

it("lists the lead's own row while the lead has something to say, and always when it works alone", () => {
  const led = (state: OfficeWorkRow["state"]) => goal("g", "Goal", [row("g", { state }), row("task", { state: "waiting" })]);
  const lead = (state: OfficeWorkRow["state"]) => [...goalRows(led(state), null, NOW).live, ...goalRows(led(state), null, NOW).finished].some((each) => each.id === "g");
  expect((["needs-you", "working", "failed", "stopped", "waiting", "done"] as const).filter(lead)).toEqual(["needs-you", "working", "failed", "stopped"]);
  const alone = goal("g", "Goal", [row("g", { state: "waiting" })], { hidden: 2 });
  expect(ids(goalRows(alone, null, NOW).live)).toEqual(["g"]);
  expect(tasksDone(goalTasks(alone))).toEqual({ done: 0, total: 1 });
});

it("puts goals under the department that leads them, in the sidebar's order, and loses none", () => {
  const lost = goal("lost", "Lost", [row("lost", { department: "Gone" })]);
  const groups = goalsByDepartment([campaign, game, bugs, lost], [{ key: "", name: "General" }, { key: "Game development", name: "Game development" }, { key: "Marketing", name: "Marketing" }]);
  expect(groups.map((each) => [each.name, each.goals.map(({ id }) => id)])).toEqual([["Game development", ["space", "bugs"]], ["Marketing", ["spring"]], ["Gone", ["lost"]]]);
});

it("counts a lead at work elsewhere, and lists one that waits only for work nobody here may open", () => {
  const led = goal("g", "Goal", [row("g", { department: "Marketing" }), row("art")]);
  expect(goalRows(led, "Game development", NOW).elsewhere).toBe(1);
  const waiting = goal("g", "Goal", [row("g", { state: "waiting", hiddenNeeds: 1 }), row("art", { state: "done", finishedAt: NOW })], { hidden: 1 });
  expect(ids(goalRows(waiting, null, NOW).live)).toEqual(["g"]);
});

it("names General for work whose department isn't on the list", () => {
  setLocale("en");
  const general = goal("g", "Goal", [row("g", { department: "" })]);
  expect(goalsByDepartment([general], [{ key: "Marketing", name: "Marketing" }]).map((each) => each.name)).toEqual(["General"]);
});
