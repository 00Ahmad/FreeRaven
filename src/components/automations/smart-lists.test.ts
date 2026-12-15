import { describe, expect, it } from "vitest";
import type { Automation } from "@/lib/automations";
import type { RoutineRun } from "@/lib/routines";
import { inSmartList, runLog, smartListCounts } from "./smart-lists";

const NOW = new Date(2026, 11, 14, 9, 0).getTime();
const automation = (over: Partial<Automation>): Automation => ({
  kind: "schedule", id: "a", name: "Digest", botId: "pepper", instructions: "", enabled: true, nextRunAt: null, runs: [], ...over,
});
const run = (id: string, at: number): RoutineRun => ({ id, routineId: "a", startedAt: at } as unknown as RoutineRun);

describe("smart lists", () => {
  it("puts a schedule due later today in Today and Scheduled", () => {
    const due = automation({ nextRunAt: new Date(2026, 11, 14, 17, 0).getTime() });
    expect(inSmartList("today", due, NOW)).toBe(true);
    expect(inSmartList("scheduled", due, NOW)).toBe(true);
    expect(inSmartList("events", due, NOW)).toBe(false);
  });

  it("puts webhooks and app events under When something happens, and a switched-off one under Paused only", () => {
    expect(inSmartList("events", automation({ kind: "webhook" }), NOW)).toBe(true);
    const off = automation({ kind: "app", enabled: false });
    expect(smartListCounts([off], NOW)).toEqual({ today: 0, scheduled: 0, events: 0, paused: 1 });
  });
});

describe("runLog", () => {
  it("lists every run newest first, or one automation's", () => {
    const a = automation({ id: "a", runs: [run("1", 100), run("3", 300)] });
    const b = automation({ id: "b", runs: [run("2", 200)] });
    expect(runLog([a, b]).map((entry) => entry.run.id)).toEqual(["3", "2", "1"]);
    expect(runLog([a, b], "b").map((entry) => entry.run.id)).toEqual(["2"]);
  });
});
