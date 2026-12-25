import { describe, expect, it } from "vitest";

import { dependsOn, heldForNeeds, needReports, needsEndedAt, openNeeds, takeNeeds, waitReceipt, type AssignmentLookup } from "./needs.ts";
import type { Assignment } from "./types.ts";

const row = (id: string, patch: Partial<Assignment> = {}): Assignment => ({
  id, rootId: "root", parentId: "root", depth: 1, origin: { kind: "person", source: "chat" },
  requester: { kind: "bot_turn", botId: "chief", threadId: "chief-chat" },
  assignee: { botId: `bot-${id}`, destination: { kind: "work_thread", threadId: `thread-${id}` } },
  mode: "work", reply: "resume", brief: id, status: "queued", level: "ask", levelSource: "own", executions: 0, restarts: 0,
  createdAt: 1, lastActivityAt: 1, result: "", rework: false, version: 1, ...patch,
});
const root = (patch: Partial<Assignment> = {}): Assignment => ({ ...row("root", { depth: 0, status: "running", executions: 1, ...patch }), parentId: undefined });
const rowsOf = (...rows: Assignment[]): AssignmentLookup => ({
  get: (id) => rows.find((one) => one.id === id),
  children: (id) => rows.filter((one) => one.parentId === id),
});

describe("takeNeeds", () => {
  const one = row("aaaaaaaa-1111"), two = row("bbbbbbbb-1111"), twin = row("bbbbbbbb-2222");
  const top = root();
  const tree = [top, one, two, twin];
  const take = (wanted: string[], returns = true) => takeNeeds(rowsOf(...tree), tree, [top], wanted, returns);

  it("takes ids of the same tree once each, whole or as the only start of 8 characters or more", () => {
    expect(take([one.id, "AAAAAAAA", two.id])).toEqual({ needs: [one.id, two.id], dropped: [] });
    expect(take(["bbbbbbbb", "aaaaaaa", "nowhere-at-all", ""])).toEqual({ needs: [], dropped: ["bbbbbbbb", "aaaaaaa", "nowhere-at-all", ""] });
  });

  it("never takes an ancestor, whether or not the ancestor waits for the new work", () => {
    expect(take([top.id])).toEqual({ needs: [], dropped: [top.id] });
    expect(take([top.id], false)).toEqual({ needs: [], dropped: [top.id] });
  });

  it("drops work that waits on the requester, unless the requester does not wait for the new work", () => {
    const parent = row("parent", { status: "running", executions: 1 });
    const after = row("after", { needs: ["parent"] });
    const all = [top, parent, after];
    expect(takeNeeds(rowsOf(...all), all, [top, parent], ["after"], true)).toEqual({ needs: [], dropped: ["after"] });
    expect(takeNeeds(rowsOf(...all), all, [top, parent], ["after"], false)).toEqual({ needs: ["after"], dropped: [] });
  });
});

describe("openNeeds", () => {
  it("holds queued work that never started for its unfinished needs only", () => {
    const done = row("done", { status: "completed", finishedAt: 5 }), stopped = row("stopped", { status: "cancelled", finishedAt: 9 }), busy = row("busy", { status: "running", executions: 1 });
    const n = row("n", { needs: ["done", "stopped", "busy", "pruned"] });
    const rows = rowsOf(root(), done, stopped, busy, n);
    expect(openNeeds(rows, n).map((need) => need.id)).toEqual(["busy"]);
    expect(needsEndedAt(rows, n)).toBe(9);
    expect(heldForNeeds([busy])).toBe("waiting for assignment busy to end");
    for (const patch of [{ status: "running" as const, executions: 1 }, { executions: 1 }, { needs: undefined }]) expect(openNeeds(rows, { ...n, ...patch })).toEqual([]);
  });

  it("lets go of every need in a circle, direct or through work handed on", () => {
    const a = row("a", { needs: ["b"] }), b = row("b", { needs: ["a"] });
    expect(openNeeds(rowsOf(a, b), a)).toEqual([]);
    const lead = row("lead", { status: "waiting", executions: 1 });
    const part = row("part", { parentId: "lead", needs: ["next"] }), next = row("next", { needs: ["lead"] });
    const rows = rowsOf(lead, part, next);
    expect(dependsOn(rows, "lead", "next")).toBe(true);
    expect(openNeeds(rows, part)).toEqual([]);
    expect(openNeeds(rows, next)).toEqual([]);
    const notice = rowsOf(lead, { ...part, reply: "none" }, next);
    expect(openNeeds(notice, next).map((need) => need.id)).toEqual(["lead"]);
  });
});

it("reports how each need ended, with a name only for a row that is still there", () => {
  const rows = rowsOf(row("ok", { status: "completed" }), row("bad", { status: "failed" }), row("cut", { status: "cancelled" }), row("open"));
  expect(needReports(rows, row("n", { needs: ["ok", "bad", "cut", "open", "gone"] }), (need) => need.assignee.botId)).toEqual([
    { id: "ok", end: "finished", who: "bot-ok" }, { id: "bad", end: "failed", who: "bot-bad" }, { id: "cut", end: "stopped", who: "bot-cut" },
    { id: "open", end: "unfinished", who: "bot-open" }, { id: "gone", end: "unknown" },
  ]);
});

describe("waitReceipt", () => {
  it("says when the work starts and what it does not wait for", () => {
    expect(waitReceipt(0, 0, [])).toBeUndefined();
    expect(waitReceipt(1, 1, [])).toBe("starts once 1 earlier assignment has ended");
    expect(waitReceipt(2, 3, [])).toBe("starts once 2 earlier assignments have ended");
    expect(waitReceipt(0, 2, [])).toBe("what it was to wait for has already ended, so nothing holds it");
    expect(waitReceipt(1, 1, ["nope"])).toBe("starts once 1 earlier assignment has ended; cannot wait for nope (not earlier work of this request, or it waits on you)");
  });

  it("stays short however many ids are dropped", () => {
    const text = waitReceipt(8, 8, Array.from({ length: 8 }, (_, i) => `${i}`.repeat(100)))!;
    expect(text).toContain("and 5 more");
    expect(text.length).toBeLessThanOrEqual(200);
  });
});
