import type { Workflow } from "../../shared/workflows/format.ts";
import { runProblems } from "../../shared/workflows/format.ts";
import {
  boxPrompt, chosenOutput, isInstruction, MAX_TURNS_PER_RUN, MAX_VISITS_PER_BOX, outputReminder, readyBoxes, withoutOutputLine,
  type WorkflowArrival, type WorkflowRun,
} from "../../shared/workflows/run.ts";
import type { Status } from "../runtime/types.ts";
import { newRunId, type WorkflowStore } from "./store.ts";

export interface WorkflowRequestView {
  status: Status;
  result: string;
  question?: string;
}

export interface WorkflowRunnerDeps {
  store: WorkflowStore;
  now(): number;
  bot(id: string): { id: string; name: string } | undefined;
  /** A new conversation with the agent for one run; null when it cannot have one. */
  openConversation(agentId: string, title: string): string | null;
  conversationExists(agentId: string, threadId: string): boolean;
  /** A turn would be admitted in that conversation now, and nothing it handed out still runs. */
  canStart(agentId: string, threadId: string): boolean;
  /** Sends `text` as a new request in the conversation and resolves with its assignment id. Rejects with code
   * `thread_busy` or `thread_limit` when the conversation lost its free slot. */
  send(agentId: string, threadId: string, text: string, trigger: WorkflowRun["trigger"]): Promise<string>;
  request(id: string): WorkflowRequestView | undefined;
  stopTurn(agentId: string, threadId: string): void;
  changed(run: WorkflowRun): void;
}

export type StartResult = { run: WorkflowRun } | { error: string; status: number };

const BUSY = new Set(["thread_busy", "thread_limit"]);
const OPEN: ReadonlySet<Status> = new Set(["queued", "running", "waiting", "resume"]);

export function createWorkflowRunner(deps: WorkflowRunnerDeps) {
  const { store } = deps;
  const sending = new Set<string>();

  function log(run: WorkflowRun, text: string, boxId?: string): void {
    run.log.push({ at: deps.now(), ...(boxId ? { boxId } : {}), text });
    if (run.log.length > 400) run.log.splice(0, run.log.length - 400);
  }

  function commit(run: WorkflowRun): void {
    store.saveRun(run);
    deps.changed(run);
  }

  function end(run: WorkflowRun, status: Exclude<WorkflowRun["status"], "running">, reason?: string): void {
    run.status = status;
    run.finishedAt = deps.now();
    if (reason) run.reason = reason;
    delete run.current;
    for (const box of Object.values(run.boxes)) if (box.state === "waiting" || box.state === "running" || box.state === "needs-you") box.state = "skipped";
    log(run, reason ?? (status === "done" ? "Finished." : "Ended."));
    commit(run);
  }

  function fail(run: WorkflowRun, boxId: string | undefined, reason: string): void {
    if (boxId && run.boxes[boxId]) {
      run.boxes[boxId]!.state = "failed";
      run.boxes[boxId]!.finishedAt = deps.now();
    }
    end(run, "failed", reason);
  }

  function fire(run: WorkflowRun, boxId: string, port: string, text: string): void {
    for (const line of run.graph.lines) {
      if (line.from.box !== boxId || line.from.port !== port) continue;
      const arrival: WorkflowArrival = { lineId: line.id, text, at: deps.now() };
      (run.inbox[line.to.box] ??= []).push(arrival);
      run.fired.push({ lineId: line.id, at: arrival.at });
    }
  }

  function titleOf(run: WorkflowRun, boxId: string): string {
    return run.graph.boxes.find((box) => box.id === boxId)?.title ?? boxId;
  }

  function start(workflow: Workflow, options: { trigger: WorkflowRun["trigger"]; agentId?: string }): StartResult {
    const agentId = options.agentId ?? workflow.agentId;
    const problems = runProblems({ ...workflow, agentId }, (id) => Boolean(deps.bot(id)));
    if (problems.length) return { error: problems.join(" "), status: 422 };
    if (store.runsOf(workflow.id).some((run) => run.status === "running")) return { error: "This workflow is already running.", status: 409 };
    const count = store.runsOf(workflow.id).length + 1;
    const threadId = deps.openConversation(agentId, `${workflow.name} · run ${count}`);
    if (!threadId) return { error: "Could not open a conversation for this run.", status: 503 };
    const now = deps.now();
    const run: WorkflowRun = {
      version: 1, id: newRunId(), workflowId: workflow.id, workflowName: workflow.name, agentId, threadId,
      trigger: options.trigger, status: "running", startedAt: now, graph: structuredClone(workflow.graph),
      boxes: Object.fromEntries(workflow.graph.boxes.map((box) => [box.id, { state: "waiting" as const, visits: 0 }])),
      inbox: {}, fired: [], log: [], turns: 0,
    };
    const startBox = run.graph.boxes.find((box) => box.kind === "start")!;
    run.boxes[startBox.id] = { state: "done", visits: 1, startedAt: now, finishedAt: now };
    if (startBox.kind === "start") for (const port of startBox.outputs) fire(run, startBox.id, port.id, "");
    log(run, options.trigger === "schedule" ? "Started on schedule." : "Started.");
    commit(run);
    void advance(run);
    return { run };
  }

  async function next(run: WorkflowRun): Promise<void> {
    for (;;) {
      const ready = readyBoxes(run.graph, run.inbox);
      if (!ready.length) {
        const reachedEnd = run.graph.boxes.some((box) => box.kind === "end" && run.boxes[box.id]?.state === "done");
        return end(run, "done", reachedEnd ? undefined : "Finished without reaching an End box.");
      }
      const box = run.graph.boxes.find((one) => one.id === ready[0])!;
      const arrivals = run.inbox[box.id] ?? [];
      if (box.kind === "end") {
        delete run.inbox[box.id];
        const state = run.boxes[box.id]!;
        Object.assign(state, { state: "done", visits: state.visits + 1, finishedAt: deps.now(), result: arrivals.map((one) => one.text).filter(Boolean).join("\n\n") });
        log(run, `Reached ${box.title}.`, box.id);
        continue;
      }
      if (!isInstruction(box)) return;
      const state = run.boxes[box.id]!;
      if (state.visits >= MAX_VISITS_PER_BOX) return fail(run, box.id, `${box.title} ran ${MAX_VISITS_PER_BOX} times, so the loop was stopped.`);
      if (run.turns >= MAX_TURNS_PER_RUN) return fail(run, box.id, `The run reached ${MAX_TURNS_PER_RUN} steps, so it was stopped.`);
      if (!deps.conversationExists(run.agentId, run.threadId)) return fail(run, box.id, "The run's conversation was closed or its agent removed.");
      if (!deps.canStart(run.agentId, run.threadId)) return commit(run);
      delete run.inbox[box.id];
      run.current = { boxId: box.id, since: deps.now(), retried: false, arrivals };
      Object.assign(state, { state: "running", visits: state.visits + 1, startedAt: deps.now() });
      delete state.question;
      run.turns += 1;
      log(run, `Started ${box.title}.`, box.id);
      commit(run);
      const handTo = box.botId && box.botId !== run.agentId ? deps.bot(box.botId) : undefined;
      if (box.botId && box.botId !== run.agentId && !handTo) return fail(run, box.id, `The bot for ${box.title} was removed.`);
      return send(run, boxPrompt({ workflowName: run.workflowName, box, graph: run.graph, arrivals, ...(handTo ? { handTo } : {}) }), () => {
        run.inbox[box.id] = [...arrivals, ...(run.inbox[box.id] ?? [])];
        delete run.current;
        Object.assign(state, { state: "waiting", visits: state.visits - 1 });
        run.turns -= 1;
      });
    }
  }

  async function send(run: WorkflowRun, text: string, undo: () => void): Promise<void> {
    const current = run.current!;
    try {
      current.rootId = await deps.send(run.agentId, run.threadId, text, run.trigger);
      if (run.status === "running") commit(run);
    } catch (error) {
      if (run.status !== "running") return;
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === "string" && BUSY.has(code)) {
        undo();
        return commit(run);
      }
      fail(run, current.boxId, error instanceof Error ? error.message : String(error));
    }
  }

  function settle(run: WorkflowRun, view: WorkflowRequestView): Promise<void> | void {
    const current = run.current!;
    const box = run.graph.boxes.find((one) => one.id === current.boxId);
    if (!box || !isInstruction(box)) return fail(run, current.boxId, "The step is gone from the run.");
    const state = run.boxes[box.id]!;
    if (view.status === "needs_input") {
      if (state.state === "needs-you" && state.question === view.question) return;
      state.state = "needs-you";
      if (view.question) state.question = view.question;
      log(run, `${box.title} needs you.`, box.id);
      return commit(run);
    }
    if (OPEN.has(view.status)) {
      if (state.state !== "needs-you") return;
      state.state = "running";
      delete state.question;
      return commit(run);
    }
    if (view.status !== "completed") return fail(run, box.id, `${box.title} ${view.status === "cancelled" ? "was stopped" : "failed"}.`);
    const result = current.retried ? state.result ?? "" : withoutOutputLine(view.result);
    const output = box.outputs.length === 1 ? box.outputs[0]!.id : chosenOutput(view.result, box.outputs);
    if (!output) {
      if (current.retried) return fail(run, box.id, `${box.title} did not say which output its result goes down.`);
      current.retried = true;
      delete current.rootId;
      state.result = result;
      log(run, `Asked ${box.title} which output to use.`, box.id);
      commit(run);
      return send(run, outputReminder(box), () => undefined);
    }
    Object.assign(state, { state: "done", output, result, finishedAt: deps.now() });
    delete run.current;
    fire(run, box.id, output, result);
    log(run, `Finished ${box.title} → ${box.outputs.find((one) => one.id === output)?.name ?? output}.`, box.id);
    return next(run);
  }

  async function advance(run: WorkflowRun): Promise<void> {
    if (run.status !== "running" || sending.has(run.id)) return;
    sending.add(run.id);
    try {
      const current = run.current;
      if (!current) return await next(run);
      if (!current.rootId) return await resend(run);
      const view = deps.request(current.rootId);
      if (!view) return fail(run, current.boxId, `The request for ${titleOf(run, current.boxId)} is gone.`);
      await settle(run, view);
    } finally {
      sending.delete(run.id);
    }
  }

  async function resend(run: WorkflowRun): Promise<void> {
    const box = run.graph.boxes.find((one) => one.id === run.current?.boxId);
    if (!run.current?.retried || !box || !isInstruction(box) || !deps.canStart(run.agentId, run.threadId)) return;
    await send(run, outputReminder(box), () => undefined);
  }

  function recover(): void {
    for (const run of store.running()) {
      const current = run.current;
      if (!current || current.rootId || current.retried) continue;
      run.inbox[current.boxId] = [...current.arrivals, ...(run.inbox[current.boxId] ?? [])];
      const state = run.boxes[current.boxId];
      if (state) Object.assign(state, { state: "waiting", visits: Math.max(0, state.visits - 1) });
      run.turns = Math.max(0, run.turns - 1);
      delete run.current;
      store.saveRun(run);
    }
  }

  function stop(runId: string): WorkflowRun | undefined {
    const run = store.run(runId);
    if (!run || run.status !== "running") return run;
    const turn = run.current;
    end(run, "stopped", "Stopped.");
    if (turn) deps.stopTurn(run.agentId, run.threadId);
    return run;
  }

  return {
    start, stop, recover,
    tick: async (): Promise<void> => { await Promise.all(store.running().map((run) => advance(run))); },
  };
}

export type WorkflowRunner = ReturnType<typeof createWorkflowRunner>;
