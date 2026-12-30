import { describe, expect, it } from "vitest";

import type { OfficeRowState, OfficeWorkRow } from "../../shared/office-work.ts";
import { blockingChain } from "./blocking.ts";

function row(id: string, state: OfficeRowState, patch: Partial<OfficeWorkRow> = {}): OfficeWorkRow {
  return { id, botId: id, botName: id, threadId: `t-${id}`, task: id, state, stateSince: 1_000, ...patch };
}

describe("what a goal is stuck on", () => {
  it("follows the lead down to the row that waits on the person", () => {
    const rows = [
      row("lead", "waiting"),
      row("writer", "waiting", { parentId: "lead" }),
      row("editor", "needs-you", { parentId: "writer" }),
      row("scout", "working", { parentId: "lead" }),
    ];
    expect(blockingChain(rows, "lead")).toEqual(["lead", "writer", "editor"]);
  });

  it("says nothing while every open row still moves", () => {
    const rows = [row("lead", "waiting"), row("writer", "working", { parentId: "lead" }), row("scout", "done", { parentId: "lead" })];
    expect(blockingChain(rows, "lead")).toBeUndefined();
    expect(blockingChain([row("lead", "working")], "lead")).toBeUndefined();
  });

  it("stops at a failure nobody sent again, and goes past one that was", () => {
    const failed = [row("lead", "waiting"), row("writer", "failed", { parentId: "lead" })];
    expect(blockingChain(failed, "lead")).toEqual(["lead", "writer"]);
    const retried = [
      row("lead", "waiting"),
      row("writer", "failed", { parentId: "lead", replacedBy: "writer-2" }),
      row("writer-2", "working", { parentId: "lead" }),
    ];
    expect(blockingChain(retried, "lead")).toBeUndefined();
  });

  it("stops at a row that waits while nothing it waits for runs", () => {
    expect(blockingChain([row("lead", "waiting"), row("scout", "done", { parentId: "lead" })], "lead")).toEqual(["lead"]);
    const queued = [row("lead", "waiting"), row("design", "waiting", { parentId: "lead" })];
    expect(blockingChain(queued, "lead")).toEqual(["lead", "design"]);
  });

  it("does not call a row stuck that waits on teammates it was handed to wait for while they work", () => {
    const rows = [
      row("lead", "waiting"),
      row("draft", "working", { parentId: "lead" }),
      row("publish", "waiting", { parentId: "lead", needs: ["draft"] }),
    ];
    expect(blockingChain(rows, "lead")).toBeUndefined();
  });

  it("reaches the fix of work sent back and the check of done work", () => {
    const rows = [
      row("lead", "waiting"),
      row("built", "done", { parentId: "lead", replacedBy: "fix" }),
      row("fix", "needs-you", { parentId: "built" }),
    ];
    expect(blockingChain(rows, "lead")).toEqual(["lead", "built", "fix"]);
  });

  it("takes what waits on the person before a failure, and the longer stuck of two alike", () => {
    const rows = [
      row("lead", "waiting"),
      row("a", "failed", { parentId: "lead", stateSince: 100 }),
      row("b", "needs-you", { parentId: "lead", stateSince: 900 }),
      row("c", "needs-you", { parentId: "lead", stateSince: 500 }),
    ];
    expect(blockingChain(rows, "lead")).toEqual(["lead", "c"]);
  });

  it("ends, without looping, on rows that name each other", () => {
    const rows = [row("lead", "waiting"), row("a", "waiting", { parentId: "lead", needs: ["b"] }), row("b", "waiting", { parentId: "lead", needs: ["a"] })];
    expect(blockingChain(rows, "lead")).toEqual(["lead", "a", "b"]);
  });

  it("ignores stopped work", () => {
    expect(blockingChain([row("lead", "working"), row("a", "stopped", { parentId: "lead" })], "lead")).toBeUndefined();
  });
});
