import { expect, it } from "vitest";
import { progressShare } from "./office-work";

it("progressShare is a 0..1 share and 0 for nothing to do", () => {
  expect(progressShare({ done: 1, total: 4 })).toBe(0.25);
  expect(progressShare({ done: 0, total: 0 })).toBe(0);
  expect(progressShare({ done: 5, total: 4 })).toBe(1);
});
