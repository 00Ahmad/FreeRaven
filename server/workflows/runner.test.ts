import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { Workflow, WorkflowBox, WorkflowLine } from "../../shared/workflows/format.ts";
import type { Status } from "../runtime/types.ts";
import { createWorkflowRunner, type WorkflowRequestView } from "./runner.ts";
import { createWorkflowSchedule } from "./schedule.ts";
import { createWorkflowStore, type WorkflowStore } from "./store.ts";

const at = { x: 0, y: 0 };
const port = (id: string) => ({ id, name: id });
const step = (id: string, outputs = ["out"], botId = ""): WorkflowBox => ({
  id, kind: "instruction", at, title: id, instruction: `do ${id}`, botId, inputs: [port("in")], outputs: outputs.map(port),
});
const line = (id: string, from: string, to: string, fromPort = from === "start" ? "go" : "out"): WorkflowLine =>
  ({ id, from: { box: from, port: fromPort }, to: { box: to, port: "in" } });

function workflow(boxes: WorkflowBox[], lines: WorkflowLine[]): Workflow {
  return {
    version: 1, id: "wf-abcdef12", name: "Daily", agentId: "agent", on: true, createdAt: 1, updatedAt: 1,
    graph: { boxes: [{ id: "start", kind: "start", at, title: "Start", outputs: [port("go")], runButton: true }, ...boxes, { id: "end", kind: "end", at, title: "End", inputs: [port("in")] }], lines },
  };
}

interface Sent { id: string; text: string; trigger: string }

let dir: string;
let store: WorkflowStore;
let sent: Sent[];
let requests: Map<string, WorkflowRequestView>;
let free: boolean;
let stopped: string[];
let clock: number;

function runner() {
  return createWorkflowRunner({
    store, now: () => clock, bot: (id) => (["agent", "qa"].includes(id) ? { id, name: id.toUpperCase() } : undefined),
    openConversation: () => "thread-1", conversationExists: () => true, canStart: () => free,
    send: async (_agent, _thread, text, trigger) => {
      const id = `req-${sent.length + 1}`;
      sent.push({ id, text, trigger });
      requests.set(id, { status: "running", result: "" });
      return id;
    },
    request: (id) => requests.get(id), stopTurn: (_agent, threadId) => { stopped.push(threadId); }, changed: () => undefined,
  });
}

const finish = (id: string, result: string, status: Status = "completed") => requests.set(id, { status, result });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fr-workflows-"));
  store = createWorkflowStore(dir);
  sent = [];
  requests = new Map();
  free = true;
  stopped = [];
  clock = 1_000;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("workflow runner", () => {
  it("runs boxes in order, passes results on and ends at End", async () => {
    const flow = workflow([step("check"), step("report")], [line("s", "start", "check"), line("c", "check", "report"), line("r", "report", "end")]);
    const work = runner();
    const started = work.start(flow, { trigger: "button" });
    if ("error" in started) throw new Error(started.error);
    await work.tick();
    expect(sent.map((one) => one.id)).toEqual(["req-1"]);
    finish("req-1", "Two PRs failed.");
    await work.tick();
    expect(sent[1]!.text).toContain('--- From "check" ---\nTwo PRs failed.');
    finish("req-2", "Posted.");
    await work.tick();
    const run = store.run(started.run.id)!;
    expect(run.status).toBe("done");
    expect(run.boxes.end).toMatchObject({ state: "done", result: "Posted." });
    expect(run.fired.map((one) => one.lineId)).toEqual(["s", "c", "r"]);
  });

  it("follows the output the agent picks, asks once when it names none, and loops back", async () => {
    const flow = workflow([step("work"), step("review", ["done", "again"])], [
      line("s", "start", "work"), line("w", "work", "review"), line("back", "review", "work", "again"), line("d", "review", "end", "done"),
    ]);
    const work = runner();
    const started = work.start(flow, { trigger: "button" });
    if ("error" in started) throw new Error(started.error);
    await work.tick();
    finish("req-1", "v1");
    await work.tick();
    finish("req-2", "Not yet, tests fail.");
    await work.tick();
    expect(sent[2]!.text).toMatch(/^Which way does this go\?/);
    finish("req-3", "OUTPUT: again");
    await work.tick();
    expect(sent[3]!.text).toContain("Not yet, tests fail.");
    finish("req-4", "v2");
    await work.tick();
    finish("req-5", "Good.\nOUTPUT: done");
    await work.tick();
    const run = store.run(started.run.id)!;
    expect(run.status).toBe("done");
    expect(run.boxes.work!.visits).toBe(2);
    expect(run.boxes.end!.result).toBe("Good.");
  });

  it("stops a loop that never ends", async () => {
    const flow = workflow([step("work"), step("review", ["done", "again"])], [
      line("s", "start", "work"), line("w", "work", "review"), line("back", "review", "work", "again"), line("d", "review", "end", "done"),
    ]);
    const work = runner();
    const started = work.start(flow, { trigger: "button" });
    if ("error" in started) throw new Error(started.error);
    for (let turn = 0; turn < 40 && store.run(started.run.id)!.status === "running"; turn += 1) {
      await work.tick();
      const last = sent.at(-1)!;
      finish(last.id, last.text.includes('step "review"') ? "OUTPUT: again" : "v");
    }
    const run = store.run(started.run.id)!;
    expect(run.status).toBe("failed");
    expect(run.reason).toMatch(/ran 10 times/);
  });

  it("shows a question as needs-you and fails the run when a step fails", async () => {
    const flow = workflow([step("check", ["out"], "qa")], [line("s", "start", "check"), line("c", "check", "end")]);
    const work = runner();
    const started = work.start(flow, { trigger: "schedule" });
    if ("error" in started) throw new Error(started.error);
    await work.tick();
    expect(sent[0]).toMatchObject({ trigger: "schedule" });
    expect(sent[0]!.text).toContain("Hand this step to QA (bot id qa)");
    requests.set("req-1", { status: "needs_input", result: "", question: "Which repo?" });
    await work.tick();
    expect(store.run(started.run.id)!.boxes.check).toMatchObject({ state: "needs-you", question: "Which repo?" });
    finish("req-1", "", "failed");
    await work.tick();
    expect(store.run(started.run.id)!).toMatchObject({ status: "failed", reason: "check failed." });
  });

  it("waits while the conversation is busy and stops on request", async () => {
    const flow = workflow([step("check")], [line("s", "start", "check"), line("c", "check", "end")]);
    const work = runner();
    free = false;
    const started = work.start(flow, { trigger: "button" });
    if ("error" in started) throw new Error(started.error);
    await work.tick();
    expect(sent).toEqual([]);
    free = true;
    await work.tick();
    expect(sent).toHaveLength(1);
    expect(work.stop(started.run.id)).toMatchObject({ status: "stopped" });
    expect(stopped).toEqual(["thread-1"]);
    expect(store.run(started.run.id)!.boxes.check!.state).toBe("skipped");
  });

  it("refuses to start an unfinished workflow or a second run", () => {
    const work = runner();
    expect(work.start(workflow([], []), { trigger: "button" })).toMatchObject({ status: 422 });
    const flow = workflow([step("check")], [line("s", "start", "check"), line("c", "check", "end")]);
    expect("run" in work.start(flow, { trigger: "button" })).toBe(true);
    expect(work.start(flow, { trigger: "button" })).toMatchObject({ status: 409 });
  });

  it("sends a box again after a restart cut it before its turn started", async () => {
    const flow = workflow([step("check")], [line("s", "start", "check"), line("c", "check", "end")]);
    const work = runner();
    free = false;
    const started = work.start(flow, { trigger: "button" });
    if ("error" in started) throw new Error(started.error);
    const run = store.run(started.run.id)!;
    run.current = { boxId: "check", since: clock, retried: false, arrivals: run.inbox.check! };
    delete run.inbox.check;
    store.saveRun(run);
    store = createWorkflowStore(dir);
    free = true;
    const again = runner();
    again.recover();
    await again.tick();
    expect(sent).toHaveLength(1);
    expect(store.run(started.run.id)!.boxes.check!.visits).toBe(1);
  });
});

describe("workflow schedule", () => {
  it("starts a workflow that is on at its time, once", () => {
    const flow = workflow([step("check")], [line("s", "start", "check"), line("c", "check", "end")]);
    const startBox = flow.graph.boxes[0]!;
    if (startBox.kind === "start") startBox.schedule = { days: [0, 1, 2, 3, 4, 5, 6], time: "09:00", timeZone: "UTC" };
    const starts: string[] = [];
    let now = Date.UTC(2027, 0, 4, 8, 0);
    const schedule = createWorkflowSchedule({ list: () => [flow], start: (one) => { starts.push(one.id); }, now: () => now });
    schedule.tick();
    expect(schedule.nextAt(flow.id)).toBe(Date.UTC(2027, 0, 4, 9, 0));
    now = Date.UTC(2027, 0, 4, 9, 0, 1);
    schedule.tick();
    schedule.tick();
    expect(starts).toEqual([flow.id]);
    expect(schedule.nextAt(flow.id)).toBe(Date.UTC(2027, 0, 5, 9, 0));
    flow.on = false;
    schedule.tick();
    expect(schedule.nextAt(flow.id)).toBeUndefined();
  });
});
