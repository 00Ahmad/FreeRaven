import { describe, expect, it } from "vitest";

import { STATE_DOT } from "./work-words";

describe("status colours", () => {
  it("match the Team map: working green, needs you orange, failed red, and done never looks like working", () => {
    expect(STATE_DOT).toMatchObject({ working: "bg-success", "needs-you": "bg-warning", failed: "bg-danger" });
    expect(STATE_DOT.done).not.toBe(STATE_DOT.working);
  });
});
