import { describe, expect, it } from "vitest";

import type { GroupRecord, Message, StoreChange } from "../store.ts";
import { createWorkLive, PUSH_EVERY_MS, READ_AGAIN_MS, type After } from "./live.ts";

const text = (id: string): Message => ({ id, parentId: null, at: 1, role: "bot", kind: "text", text: "hello" } as Message);
const plan = (id: string): Message => ({ id, parentId: null, at: 1, role: "bot", kind: "activity", tool: { name: "TodoWrite", input: "- [x] one\n- [ ] two" } } as Message);
const card = (id: string): Message => ({ id, parentId: null, at: 1, role: "bot", kind: "options", card: { title: "Allow?", options: ["Allow"] } } as Message);

function rig() {
  const listeners = new Set<(change: StoreChange) => void>();
  const timers: Array<{ ms: number; run: () => void }> = [];
  const reads = { lastRowAt: [] as string[], planOf: [] as string[] };
  const logged: string[] = [];
  let clock = 0;
  const after: After = (ms, run) => { timers.push({ ms, run }); };
  const live = createWorkLive({
    store: {
      onChange: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
      groups: [{ id: "g-dm", dm: true, threadId: "t-dm", memberIds: ["a", "b"] }] as unknown as GroupRecord[],
    },
    lastRowAt: (threadId) => { reads.lastRowAt.push(threadId); return 42; },
    planOf: (threadId) => { reads.planOf.push(threadId); return { steps: [], done: 1, total: 2 }; },
    after,
    now: () => clock,
    log: (line) => logged.push(line),
  });
  const emit = (change: StoreChange) => { for (const listener of Array.from(listeners)) listener(change); };
  const fireTimer = () => timers.shift()!.run();
  return { live, emit, timers, fireTimer, reads, logged, listeners, tick: (ms: number) => { clock += ms; } };
}

describe("work live", () => {
  it("moves on a change the maps show, and not on a chat line or a streaming patch they do not", () => {
    const { live, emit } = rig();
    emit({ type: "message", threadId: "t1", message: text("m1") });
    emit({ type: "message.patch", threadId: "t1", message: text("m1") });
    expect(live.generation()).toBe(0);
    emit({ type: "message", threadId: "t1", message: plan("m2") });
    expect(live.generation()).toBe(1);
    emit({ type: "message.patch", threadId: "t1", message: card("m3") });
    expect(live.generation()).toBe(2);
    emit({ type: "message", threadId: "t-dm", message: text("m4") });
    expect(live.generation()).toBe(3);
    emit({ type: "bot", botId: "a", threadId: "t1" });
    emit({ type: "thread", threadId: "t1", activeLeafId: "m4" });
    emit({ type: "group.deleted", groupId: "g" });
    expect(live.generation()).toBe(6);
    live.wrote();
    expect(live.generation()).toBe(7);
  });

  it("reads a conversation's last line and plan once, and again after that conversation changed", () => {
    const { live, emit, reads } = rig();
    expect(live.lastRowAt("t-dm")).toBe(42);
    live.lastRowAt("t-dm");
    live.planOf("t1", 10);
    live.planOf("t1", 10);
    live.planOf("t1", 20);
    live.planOf("t2", 10);
    expect(reads).toEqual({ lastRowAt: ["t-dm"], planOf: ["t1", "t1", "t2"] });
    emit({ type: "message.patch", threadId: "t1", message: text("m1") });
    live.planOf("t1", 10);
    live.planOf("t2", 10);
    live.lastRowAt("t-dm");
    expect(reads).toEqual({ lastRowAt: ["t-dm"], planOf: ["t1", "t1", "t2", "t1"] });
  });

  it("reads a conversation again once its reads are older than their limit", () => {
    const { live, reads, tick } = rig();
    live.lastRowAt("t1");
    tick(READ_AGAIN_MS - 1);
    live.lastRowAt("t1");
    tick(1);
    live.lastRowAt("t1");
    expect(reads.lastRowAt).toEqual(["t1", "t1"]);
  });

  it("pushes at once on a change, then once more for everything that came while it cooled", () => {
    const { live, emit, timers, fireTimer } = rig();
    let pushes = 0;
    live.onChanged(() => { pushes += 1; });
    emit({ type: "bot", botId: "a" });
    expect(pushes).toBe(1);
    expect(timers.map(({ ms }) => ms)).toEqual([PUSH_EVERY_MS]);
    emit({ type: "bot", botId: "a" });
    live.wrote();
    expect(pushes).toBe(1);
    fireTimer();
    expect(pushes).toBe(2);
    fireTimer();
    expect(pushes).toBe(2);
    expect(timers).toEqual([]);
    emit({ type: "bot", botId: "a" });
    expect(pushes).toBe(3);
  });

  it("does not push for a line the maps do not show", () => {
    const { live, emit } = rig();
    let pushes = 0;
    live.onChanged(() => { pushes += 1; });
    emit({ type: "message", threadId: "t1", message: text("m1") });
    expect(pushes).toBe(0);
  });

  it("keeps pushing to the others when one listener throws, and stops on close", () => {
    const { live, emit, fireTimer, logged, listeners } = rig();
    let pushes = 0;
    live.onChanged(() => { throw new Error("stream gone"); });
    const stop = live.onChanged(() => { pushes += 1; });
    emit({ type: "bot", botId: "a" });
    expect(pushes).toBe(1);
    expect(logged).toEqual(["work live: change listener threw: stream gone"]);
    stop();
    fireTimer();
    emit({ type: "bot", botId: "a" });
    expect(pushes).toBe(1);
    live.close();
    expect(listeners.size).toBe(0);
  });
});
