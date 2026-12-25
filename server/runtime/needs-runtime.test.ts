import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { removeTempDir } from "../testing/cleanup.ts";
import { checkInvariants } from "./invariants.ts";
import { Runtime } from "./runtime.ts";
import { openRuntimeStore, type RuntimeStore } from "./store.ts";
import { FakeClock } from "./testing/fake-clock.ts";
import { complete, fail, FakeRunner, hang, needsInput } from "./testing/fake-runner.ts";
import type { Assignment, EnqueueRequest, EnqueueResult, Limits } from "./types.ts";

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const HOUR = 60 * 60_000;

interface World { store: RuntimeStore; clock: FakeClock; runner: FakeRunner; rt: Runtime; limits: Partial<Limits>; root: Assignment }
const worlds: World[] = [];
const folders: string[] = [];

function boot(store: RuntimeStore, clock: FakeClock, runner: FakeRunner, limits: Partial<Limits>): Runtime {
  const rt = new Runtime(store, runner, { clock, limits, log: () => {} });
  runner.attach(rt);
  rt.open();
  return rt;
}

function world(limits: Partial<Limits> = {}, path = ":memory:"): World {
  const store = openRuntimeStore(path), clock = new FakeClock();
  const runner = new FakeRunner({ chief: { name: "Chief", chief: true }, dev: { name: "Dev" }, qa: { name: "QA" }, ops: { name: "Ops" } });
  const rt = boot(store, clock, runner, limits);
  const root = rt.begin({ origin: { kind: "person", source: "chat", quote: "Ship it" }, requester: { kind: "person", threadId: "t-chief" },
    assignee: { botId: "chief", destination: { kind: "standing_thread", threadId: "t-chief" } }, brief: "Ship it", level: "auto" });
  const w = { store, clock, runner, rt, limits, root };
  worlds.push(w);
  return w;
}

afterEach(() => {
  for (const w of worlds.splice(0)) { w.rt.close(); w.store.close(); }
  for (const folder of folders.splice(0)) removeTempDir(folder);
});

function hand(w: World, botId: string, patch: Partial<EnqueueRequest> = {}, from: Assignment = w.root): EnqueueResult & { ok: true } {
  const result = w.rt.enqueue(w.runner.childRequest(w.store.get(from.id)!, {
    assignee: { botId, destination: { kind: "work_thread", threadId: `t-${botId}` } }, brief: `Work for ${botId}`, ...patch }));
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const status = (w: World, a: Assignment) => w.store.get(a.id)!.status;
const step = async (w: World) => { w.rt.tick(); await flush(); };
const envelope = (w: World, a: Assignment) => w.runner.runs(a.id).at(-1)!.input!.envelope;
const heldLines = (w: World, a: Assignment) => w.store.events(a.id).filter((event) => event.kind === "held").map((event) => event.detail);
const sound = (w: World) => expect(checkInvariants(w.store, w.runner.live())).toEqual([]);

describe("work handed over to wait for other work", () => {
  it("stays queued until every need has ended, leaves its conversation free, and hears how they ended", async () => {
    const w = world();
    w.runner.script("dev", hang());
    w.runner.script("ops", hang());
    const build = hand(w, "dev").assignment, deploy = hand(w, "ops").assignment;
    const test = hand(w, "qa", { waitsFor: [build.id, deploy.id] }).assignment;
    const other = hand(w, "qa", { brief: "Something else" }).assignment;
    expect(w.store.get(test.id)!.needs).toEqual([build.id, deploy.id]);
    await step(w);
    expect([status(w, build), status(w, test), status(w, other)]).toEqual(["running", "queued", "completed"]);
    await step(w);
    expect(heldLines(w, test)).toEqual([`waiting for assignments ${build.id}, ${deploy.id} to end`]);
    w.runner.release(build.id, complete("SECRET-RESULT"));
    await flush();
    await step(w);
    expect(status(w, test)).toBe("queued");
    expect(heldLines(w, test).at(-1)).toBe(`waiting for assignment ${deploy.id} to end`);
    w.runner.release(deploy.id, fail("provider_error", "SECRET-ERROR"));
    await flush();
    await step(w);
    expect(status(w, test)).toBe("completed");
    expect(envelope(w, test)).toContain(`@Dev, assignment ${build.id}, finished; @Ops, assignment ${deploy.id}, failed.`);
    expect(envelope(w, test)).not.toContain("SECRET");
    w.rt.end(w.root.id, { ok: true, text: "Handed out" });
    await step(w);
    expect(status(w, w.root)).toBe("completed");
    sound(w);
  });

  it("changes nothing for work without it", async () => {
    const w = world();
    const result = hand(w, "dev");
    expect(result).not.toHaveProperty("droppedNeeds");
    expect(result.assignment).not.toHaveProperty("needs");
    await step(w);
    expect(status(w, result.assignment)).toBe("completed");
    expect(envelope(w, result.assignment)).not.toContain("start after other work");
  });

  it("goes ahead, told so, when a need is stopped; a stop of the whole request ends it unstarted", async () => {
    const w = world();
    w.runner.script("dev", hang(), hang());
    const build = hand(w, "dev").assignment;
    const test = hand(w, "qa", { waitsFor: [build.id] }).assignment;
    await step(w);
    w.rt.cancel(build.id);
    await step(w);
    expect(status(w, test)).toBe("completed");
    expect(envelope(w, test)).toContain("was stopped before it finished");
    const again = hand(w, "dev", { brief: "Again" }).assignment;
    const after = hand(w, "qa", { brief: "After again", waitsFor: [again.id] }).assignment;
    await step(w);
    w.rt.stopRequester({ threadId: "t-chief" });
    await step(w);
    expect([status(w, again), status(w, after)]).toEqual(["cancelled", "cancelled"]);
    expect(w.runner.runs(after.id)).toEqual([]);
    sound(w);
  });

  it("starts at once and keeps the record when every need had already ended", async () => {
    const w = world();
    const build = hand(w, "dev").assignment;
    await step(w);
    const test = hand(w, "qa", { waitsFor: [build.id] });
    expect(w.rt.pace()).toBe("busy");
    await step(w);
    expect(w.store.get(test.assignment.id)).toMatchObject({ status: "completed", needs: [build.id] });
    expect(heldLines(w, test.assignment)).toEqual([]);
  });

  it("drops ids it cannot wait for and hands the work out all the same", async () => {
    const w = world();
    const elsewhere = w.rt.begin({ origin: { kind: "person", source: "chat" }, requester: { kind: "person", threadId: "t-ops" },
      assignee: { botId: "ops", destination: { kind: "standing_thread", threadId: "t-ops" } }, brief: "Another request", level: "auto" });
    const foreign = hand(w, "dev", {}, elsewhere).assignment;
    const result = hand(w, "qa", { waitsFor: [foreign.id, w.root.id, "no-such-id"] });
    expect(result.droppedNeeds).toEqual([foreign.id, w.root.id, "no-such-id"]);
    expect(result.assignment).not.toHaveProperty("needs");
    await step(w);
    expect(status(w, result.assignment)).toBe("completed");
  });

  it("is one request with the same brief sent before, whatever it is to wait for", () => {
    const w = world();
    const build = hand(w, "dev").assignment, first = hand(w, "qa").assignment;
    const repeat = hand(w, "qa", { waitsFor: [build.id] });
    expect(repeat).toMatchObject({ duplicate: true, assignment: { id: first.id } });
    expect(w.store.get(first.id)).not.toHaveProperty("needs");
  });
});

describe("the clocks of held work", () => {
  it("starts the queue window when the last need ends", async () => {
    const w = world({ queueMs: HOUR, stallMs: 1_000 * HOUR, turnStallMs: 1_000 * HOUR });
    w.runner.script("dev", hang());
    const build = hand(w, "dev").assignment;
    const test = hand(w, "qa", { waitsFor: [build.id] }).assignment;
    w.runner.setCanStart("qa", false);
    await step(w);
    w.clock.advance(5 * HOUR);
    await step(w);
    expect(status(w, test)).toBe("queued");
    w.runner.release(build.id);
    await flush();
    w.clock.advance(HOUR - 1);
    await step(w);
    expect(status(w, test)).toBe("queued");
    w.clock.advance(2);
    await step(w);
    expect(w.store.get(test.id)).toMatchObject({ status: "failed", outcome: "expired" });
  });

  it("still ends a tree whose needed work never moves, and goes ahead when that work expires first", async () => {
    const stalled = world({ stallMs: HOUR });
    stalled.runner.setCanStart("dev", false);
    const held = hand(stalled, "qa", { waitsFor: [hand(stalled, "dev").assignment.id] }).assignment;
    stalled.clock.advance(HOUR + 1);
    await step(stalled);
    expect(stalled.store.get(held.id)).toMatchObject({ status: "failed", outcome: "stalled" });

    const expired = world({ queueMs: HOUR });
    expired.runner.setCanStart("dev", false);
    const next = hand(expired, "qa", { waitsFor: [hand(expired, "dev").assignment.id] }).assignment;
    expired.clock.advance(HOUR + 1);
    await step(expired);
    expect(status(expired, next)).toBe("completed");
  });

  it("keeps no busy pace by itself, waits out a question for the person, and is due as soon as its need ends", async () => {
    const w = world();
    w.runner.script("dev", needsInput("Which account?"));
    const build = hand(w, "dev").assignment;
    const test = hand(w, "qa", { waitsFor: [build.id] }).assignment;
    await step(w);
    w.rt.end(w.root.id, { ok: true, text: "Handed out" });
    w.runner.script("chief", complete("Passed the question on"));
    await step(w);
    await step(w);
    expect([status(w, build), status(w, test), status(w, w.root)]).toEqual(["needs_input", "queued", "waiting"]);
    expect(w.rt.pace()).toBe("parked");
    w.rt.cancel(build.id);
    expect(w.rt.pace()).toBe("busy");
    await step(w);
    expect(status(w, test)).toBe("completed");
  });
});

describe("circles", () => {
  it("does not let work wait for something that waits on its requester", async () => {
    const w = world();
    w.runner.script("dev", hang());
    const lead = hand(w, "dev").assignment;
    const after = hand(w, "qa", { waitsFor: [lead.id] }).assignment;
    await step(w);
    const part = hand(w, "ops", { waitsFor: [after.id] }, lead);
    expect(part.droppedNeeds).toEqual([after.id]);
    w.runner.release(lead.id);
    for (let i = 0; i < 5; i += 1) await step(w);
    expect([part.assignment, lead, after].map((a) => status(w, a))).toEqual(["completed", "completed", "completed"]);
    sound(w);
  });

  it("runs stored work that waits for itself in a circle", async () => {
    const w = world();
    const one = hand(w, "dev").assignment, two = hand(w, "qa", { waitsFor: [one.id] }).assignment;
    w.store.update({ ...w.store.get(one.id)!, needs: [two.id] });
    expect(w.rt.pace()).toBe("busy");
    for (let i = 0; i < 3; i += 1) await step(w);
    expect([status(w, one), status(w, two)]).toEqual(["completed", "completed"]);
  });

  it("runs work held for an earlier hand-off in the same room conversation", async () => {
    const w = world();
    const room = { kind: "room_thread" as const, threadId: "t-room", groupId: "room" };
    const same = { assignee: { botId: "dev", destination: room } };
    const first = hand(w, "dev", same).assignment;
    const second = hand(w, "dev", { ...same, brief: "Second", waitsFor: [first.id] }).assignment;
    for (let i = 0; i < 3; i += 1) await step(w);
    expect([status(w, first), status(w, second)]).toEqual(["completed", "completed"]);
  });
});

it("is still held after the database file is closed and opened again, and starts once its need ends", async () => {
  const folder = mkdtempSync(join(tmpdir(), "fr-needs-"));
  folders.push(folder);
  const path = join(folder, "runtime.db");
  const w = world({ queueMs: HOUR }, path);
  w.runner.script("dev", hang(), hang());
  const build = hand(w, "dev").assignment, test = hand(w, "qa", { waitsFor: [build.id] }).assignment;
  await step(w);
  w.rt.end(w.root.id, { ok: true, text: "Handed out" });
  w.rt.close();
  w.store.close();
  w.runner.reboot();
  w.store = openRuntimeStore(path);
  w.clock.advance(3 * HOUR);
  w.rt = boot(w.store, w.clock, w.runner, w.limits);
  await step(w);
  expect(w.store.get(test.id)).toMatchObject({ status: "queued", needs: [build.id] });
  expect(status(w, build)).toBe("running");
  w.runner.release(build.id);
  await flush();
  await step(w);
  expect(status(w, test)).toBe("completed");
  sound(w);
});
