import { expect, it } from "vitest";
import { progressShare, workRowAction } from "./office-work";

it("progressShare is a 0..1 share and 0 for nothing to do", () => {
  expect(progressShare({ done: 1, total: 4 })).toBe(0.25);
  expect(progressShare({ done: 0, total: 0 })).toBe(0);
  expect(progressShare({ done: 5, total: 4 })).toBe(1);
});

it("answers a question, shows a finished result, and opens everything else, failed included", () => {
  expect(workRowAction({ state: "needs-you" })).toBe("answer");
  expect(workRowAction({ state: "done", result: "ok" })).toBe("result");
  expect(workRowAction({ state: "done" })).toBe("open");
  expect(workRowAction({ state: "failed", result: "boom" })).toBe("open");
  expect(workRowAction({ state: "working" })).toBe("open");
});
