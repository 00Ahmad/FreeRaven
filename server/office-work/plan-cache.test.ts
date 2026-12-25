import { describe, expect, it } from "vitest";

import type { OfficePlan } from "../../shared/office-work.ts";
import { PLANS_KEPT, rememberEndedPlans } from "./plan-cache.ts";
import { OFFICE_REACH } from "./range.ts";
import { ROWS_PER_READ } from "./trees.ts";

function reader(limit?: number) {
  const reads: string[] = [];
  const plan: OfficePlan = { steps: [{ text: "Step", state: "done" }], done: 1, total: 1 };
  const planOf = rememberEndedPlans((threadId) => { reads.push(threadId); return threadId === "t-none" ? undefined : plan; }, limit);
  return { planOf, reads, plan };
}

describe("the plans of ended work", () => {
  it("are read once, a missing one too", () => {
    const { planOf, reads, plan } = reader();
    expect([planOf("t-1", 1, 5), planOf("t-1", 1, 5)]).toEqual([plan, plan]);
    expect([planOf("t-none", 1, 5), planOf("t-none", 1, 5)]).toEqual([undefined, undefined]);
    expect(reads).toEqual(["t-1", "t-none"]);
  });

  it("are kept apart by conversation, start, end and bot", () => {
    const { planOf, reads } = reader();
    planOf("t-1", 1, 5);
    planOf("t-2", 1, 5);
    planOf("t-1", 2, 5);
    planOf("t-1", 1, 6);
    planOf("t-1", 1, 5, "atlas");
    expect(reads).toHaveLength(5);
  });

  it("are never kept while the work is open", () => {
    const { planOf, reads } = reader();
    planOf("t-1", 1);
    planOf("t-1", 1);
    expect(reads).toHaveLength(2);
  });

  it("are bounded: the one unread the longest goes first", () => {
    const { planOf, reads } = reader(2);
    for (const threadId of ["a", "b", "a", "c", "a"]) planOf(threadId, 1, 5);
    expect(reads).toEqual(["a", "b", "c"]);
    planOf("b", 1, 5);
    expect(reads).toEqual(["a", "b", "c", "b"]);
  });

  it("all fit when the widest range is read again", () => {
    const widest = Math.max(...Object.values(OFFICE_REACH).map((reach) => reach.goals + reach.singles));
    expect(PLANS_KEPT).toBeGreaterThan(ROWS_PER_READ + widest);
  });
});
