import { expect, it } from "vitest";

import { plan } from "./office-work-fixture";
import { goalCompletion, workPlan, workProgress } from "./work-progress";

const half = plan(1, "a", "b");

it("reads work that ended well as complete, whatever its bot left unticked", () => {
  expect(workProgress("done", { done: 3, total: 6 })).toEqual({ done: 6, total: 6 });
  expect(workPlan("done", half)).toEqual({ done: 2, total: 2, steps: [{ text: "a", state: "done" }, { text: "b", state: "done" }] });
  expect(goalCompletion({ state: "done", plan: half }, { done: 0, total: 1 })).toEqual({ done: 2, total: 2 });
  expect(goalCompletion({ state: "done" }, { done: 1, total: 3 })).toEqual({ done: 3, total: 3 });
});

it("keeps the real numbers of work that is open, failed or stopped", () => {
  for (const state of ["needs-you", "working", "waiting", "failed", "stopped"] as const) {
    expect(workProgress(state, half)).toEqual({ done: 1, total: 2 });
    expect(workPlan(state, half)).toBe(half);
    expect(goalCompletion({ state }, { done: 1, total: 3 })).toEqual({ done: 1, total: 3 });
  }
});

it("has no progress without steps", () => {
  expect(workProgress("done", undefined)).toBeUndefined();
  expect(workPlan("working", { steps: [], done: 0, total: 0 })).toBeUndefined();
});
