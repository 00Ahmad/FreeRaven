import { describe, expect, it } from "vitest";

import type { Assignment, Status } from "../runtime/types.ts";
import { treeRevisions } from "./revisions.ts";

let at = 0;
const row = (id: string, status: Status, rework = false, botId = "coder", threadId = "t-saves", brief = `Do ${id}`) =>
  ({ id, status, brief, rework, createdAt: ++at, assignee: { botId, destination: { kind: "work_thread", threadId } } }) as Assignment;
const read = (...rows: Assignment[]) => Object.fromEntries(treeRevisions(rows));

describe("work sent back within one goal", () => {
  it("counts each time up to and including the row, and links a failed or stopped one to the next try", () => {
    expect(read(row("a", "failed"), row("b", "cancelled", true), row("c", "running", true))).toEqual({
      a: { revisions: 0, replacedBy: "b" }, b: { revisions: 1, replacedBy: "c" }, c: { revisions: 2 },
    });
  });

  it("never replaces a completed row, nor one followed only by other work", () => {
    expect(read(row("a", "completed"), row("b", "completed", true))).toEqual({ a: { revisions: 0 }, b: { revisions: 1 } });
    expect(read(row("a", "failed"), row("other", "completed"))).toEqual({ a: { revisions: 0 }, other: { revisions: 0 } });
    expect(read(row("a", "failed"), row("other", "completed"), row("b", "queued", true)).a).toEqual({ revisions: 0, replacedBy: "b" });
  });

  it("takes the same request, handed over again after it failed, as another try even when it is not marked as one", () => {
    const again = (id: string, status: Status) => row(id, status, false, "coder", "t-saves", "Fix the saves");
    expect(read(again("a", "failed"), again("b", "running"))).toEqual({ a: { revisions: 0, replacedBy: "b" }, b: { revisions: 1 } });
    expect(read(again("a", "completed"), again("b", "completed"))).toEqual({ a: { revisions: 0 }, b: { revisions: 0 } });
  });

  it("replaces only the failure that was sent again, whether or not it is marked as another try", () => {
    const banner = (id: string, status: Status, rework = false) => row(id, status, rework, "coder", "t-saves", "Draw the banner");
    for (const rework of [false, true]) {
      expect(read(banner("a", "failed"), row("logo", "failed"), banner("b", "running", rework))).toEqual({
        a: { revisions: 0, replacedBy: "b" }, logo: { revisions: 0 }, b: { revisions: 1 },
      });
    }
  });

  it("starts unrelated work in the same conversation from none", () => {
    expect(read(row("a", "failed"), row("b", "completed", true), row("other", "running"))).toEqual({
      a: { revisions: 0, replacedBy: "b" }, b: { revisions: 1 }, other: { revisions: 0 },
    });
  });

  it("follows the same bot in the same conversation only, in the order the work was handed out", () => {
    expect(read(row("a", "failed"), row("elsewhere", "running", true, "coder", "t-new"), row("someone", "running", true, "tester")).a).toEqual({ revisions: 0 });
    const first = row("a", "failed");
    const second = row("b", "running", true);
    expect(read(second, first)).toEqual({ a: { revisions: 0, replacedBy: "b" }, b: { revisions: 1 } });
  });
});
