import { afterEach, describe, expect, it, vi } from "vitest";

import type { CoordinatorHost, HandoffOptions, HandoffView, HostTurnResult, RoomAddress } from "./coordinator.ts";
import { RuntimeCoordinator } from "./runtime-coordinator.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const at = (botId: string, thread = `${botId}-work`): RoomAddress => ({ botId, threadId: thread });
const chief = at("chief", "chief-chat"), lead = at("lead", "lead-chat");

interface World {
  coordinator: RuntimeCoordinator;
  runs: Array<{ id: string; botId: string; text: string }>;
  joined: string[];
  finish(id: string, text?: string): Promise<void>;
}
const open: RuntimeCoordinator[] = [];
afterEach(() => { for (const coordinator of open.splice(0)) coordinator.close(); });

/** Turns of the `held` bots run until finish() ends them; every other turn ends at once. */
function world(held: readonly string[] = [], share = false): World {
  const waiting = new Map<string, (result: HostTurnResult) => void>();
  const runs: World["runs"] = [], joined: string[] = [];
  const host: CoordinatorHost = {
    validate: () => undefined, busy: () => false, park: () => {}, report: () => {}, changed: () => {},
    run: (node, _resumed, signal, composed) => {
      runs.push({ id: node.id, botId: node.botId, text: composed.text });
      if (!held.includes(node.botId)) return Promise.resolve({ ok: true, text: `${node.botId} done` });
      return new Promise((resolve) => {
        waiting.set(node.id, resolve);
        signal.addEventListener("abort", () => resolve({ ok: false, text: "stopped" }), { once: true });
      });
    },
    names: (node, parent) => ({ requester: parent?.botId ?? "Milind", assignee: node.botId, person: "Milind" }),
    levelOf: () => ({ level: "ask" }), chiefOf: () => false,
    ...(share ? { shareAnswer: () => true, joined: (node: HandoffView) => { joined.push(node.id); } } : {}),
  };
  const coordinator = new RuntimeCoordinator({ dataDir: ":memory:", host, log: () => {} });
  open.push(coordinator);
  return { coordinator, runs, joined, async finish(id, text = "done") { waiting.get(id)!({ ok: true, text }); await flush(); } };
}
const begin = (w: World, source: RoomAddress, generation: string) =>
  w.coordinator.beginTurn({ id: generation, address: source, brief: "Ship it", level: "ask", origin: { kind: "user", request: "Ship it" } });
const tick = async (w: World) => { w.coordinator.tick(); await flush(); };

describe("RuntimeCoordinator: a hand-off that waits for others", () => {
  const send = (w: World, bot: string, options: HandoffOptions = {}, text = `Work for ${bot}`) => w.coordinator.enqueue(chief, "gen-1", undefined, at(bot), text, options);

  it("tells the sender when it starts, shows why it is held, and tells the teammate what it waited for", async () => {
    const w = world(["builder"]);
    begin(w, chief, "gen-1");
    const build = send(w, "builder");
    expect(build).not.toHaveProperty("waitNote");
    const test = send(w, "tester", { waitsFor: [build.node.id.slice(0, 8), "gone"] });
    expect(test.waitNote).toBe("starts once 1 earlier assignment has ended; cannot wait for gone (not earlier work of this request, or it waits on you)");
    await tick(w);
    expect(w.coordinator.node(test.node.id)).toMatchObject({ status: "queued", heldFor: `waiting for assignment ${build.node.id} to end` });
    expect(w.coordinator.outstandingDirect("chief-chat").map((node) => node.heldFor !== undefined)).toEqual([false, true]);
    await w.finish(build.node.id);
    await tick(w);
    const told = `This was to start after other work: @builder, assignment ${build.node.id}, finished.`;
    expect(w.runs.find((run) => run.id === test.node.id)!.text).toContain(told);
    expect(w.coordinator.note(test.node.id)).toContain(told);
    expect(w.coordinator.node(test.node.id)).not.toHaveProperty("heldFor");
  });

  it("says what a repeated call does to work already sent", () => {
    const w = world();
    begin(w, chief, "gen-1");
    const build = send(w, "builder"), test = send(w, "tester", { waitsFor: [build.node.id] });
    expect(send(w, "tester", { waitsFor: [build.node.id] })).toMatchObject({ duplicate: true, node: { id: test.node.id }, waitNote: "starts once 1 earlier assignment has ended" });
    expect(send(w, "builder", { waitsFor: [test.node.id] })).toMatchObject({ duplicate: true, waitNote: "waits_for changes nothing about work already sent" });
  });

  it("goes ahead when the person stops the work it waits for", async () => {
    const w = world(["builder"]);
    begin(w, chief, "gen-1");
    const build = send(w, "builder"), test = send(w, "tester", { waitsFor: [build.node.id] });
    await tick(w);
    expect(w.coordinator.stopHandoff(build.node.id)).toBe("stopped");
    await tick(w);
    expect(w.coordinator.node(test.node.id)?.status).toBe("completed");
    expect(w.runs.find((run) => run.id === test.node.id)!.text).toContain("was stopped before it finished");
  });
});

describe("RuntimeCoordinator: one answer for two teammates, with work that waits", () => {
  const ASK = "How many days would the database migration to the new hosting provider take, roughly?";
  const ask = (w: World, source: RoomAddress, generation: string, thread: string, options: HandoffOptions = {}) =>
    w.coordinator.enqueue(source, generation, undefined, at("expert", thread), ASK, options).node;

  it("neither joins nor is joined by a request that waits for other work", async () => {
    const w = world(["builder", "expert"], true);
    begin(w, chief, "gen-1");
    begin(w, lead, "gen-2");
    const build = w.coordinator.enqueue(chief, "gen-1", undefined, at("builder"), "Build it").node;
    const waits = ask(w, chief, "gen-1", "expert-1", { waitsFor: [build.id] });
    const plain = ask(w, lead, "gen-2", "expert-2");
    await tick(w);
    expect(w.runs.map((run) => run.id)).toEqual([build.id, plain.id]);
    await w.finish(build.id);
    await tick(w);
    expect(w.runs.map((run) => run.id)).toEqual([build.id, plain.id, waits.id]);
    expect(w.joined).toEqual([]);
  });

  it("stops waiting for a shared answer once that would hold up work waiting on it", async () => {
    const w = world(["expert"], true);
    begin(w, chief, "gen-1");
    begin(w, lead, "gen-2");
    const first = ask(w, chief, "gen-1", "expert-1");
    const second = ask(w, lead, "gen-2", "expert-2");
    await tick(w);
    expect(w.joined).toEqual([second.id]);
    const next = w.coordinator.enqueue(lead, "gen-2", undefined, at("tester"), "Plan it", { waitsFor: [second.id] }).node;
    await vi.waitFor(() => expect(w.runs.map((run) => run.id)).toEqual([first.id, second.id]), { timeout: 5_000, interval: 50 });
    await w.finish(second.id);
    await tick(w);
    expect(w.coordinator.node(next.id)?.status).toBe("completed");
  });
});
