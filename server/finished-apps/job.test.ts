import { describe, expect, it } from "vitest";
import type { Assignment, OriginKind, Status } from "../runtime/types.ts";
import { finishedJob } from "./job.ts";

let at = 0;
const row = (id: string, botId: string, status: Status = "completed", over: { parentId?: string; rootId?: string; origin?: OriginKind; mode?: string; groupId?: string } = {}) =>
  ({ id, rootId: over.rootId ?? over.parentId ?? id, ...(over.parentId ? { parentId: over.parentId } : {}), status, mode: over.mode ?? "work", createdAt: ++at,
    origin: { kind: over.origin ?? "person", source: "chat" }, assignee: { botId, destination: { kind: "work_thread", threadId: `t-${botId}`, ...(over.groupId ? { groupId: over.groupId } : {}) } } }) as Assignment;
const isLead = (botId: string) => botId.startsWith("lead");
const read = (...rows: Assignment[]) => finishedJob(rows, isLead);

describe("a finished job", () => {
  it("is over when the lead a person asked has answered and nothing under it is open", () => {
    const root = row("r", "lead");
    expect(read(root, row("a", "coder", "completed", { parentId: "r" }))).toEqual({
      askedIn: { botId: "lead", threadId: "t-lead" }, startedAt: root.createdAt, rootIds: ["r"], leads: [{ botId: "lead", threadId: "t-lead" }],
    });
    for (const open of ["queued", "running", "needs_input", "waiting", "resume"] as const) {
      expect(read(row("r", "lead"), row("a", "coder", open, { parentId: "r" }))).toBeNull();
    }
  });

  it("names the lead another bot passed the request to, and the conversation the person asked in", () => {
    expect(read(row("r", "raven"), row("a", "lead", "completed", { parentId: "r" }))).toMatchObject({
      askedIn: { botId: "raven", threadId: "t-raven" }, leads: [{ botId: "lead", threadId: "t-lead" }],
    });
  });

  it("counts requests that overlapped in one conversation as one job, from the first", () => {
    const first = row("r1", "lead");
    expect(read(first, row("r2", "lead"))).toMatchObject({ startedAt: first.createdAt, rootIds: ["r1", "r2"], leads: [{ botId: "lead" }] });
  });

  it("is nothing without a lead's completed work for a person, outside a room", () => {
    expect(read(row("r", "coder"))).toBeNull();
    expect(read(row("r", "lead", "failed"))).toBeNull();
    expect(read(row("r", "lead", "cancelled"))).toBeNull();
    expect(read(row("r", "raven"), row("a", "lead", "failed", { parentId: "r" }))).toBeNull();
    expect(read(row("r", "raven"), row("a", "lead", "completed", { parentId: "r", mode: "consult" }))).toBeNull();
    expect(read(row("r", "lead", "completed", { origin: "routine" }))).toBeNull();
    expect(read(row("r", "lead", "completed", { origin: "outside" }))).toBeNull();
    expect(read(row("r", "lead", "completed", { groupId: "room" }))).toBeNull();
  });
});
