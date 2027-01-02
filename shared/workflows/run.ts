import type { OfficePlan } from "../office-work.ts";
import type { InstructionBox, WorkflowBox, WorkflowGraph, WorkflowLine, WorkflowSchedule } from "./format.ts";

/** How far one box got in a run. `skipped` boxes never ran and show no row on the Work page. */
export type WorkflowBoxState = "waiting" | "running" | "needs-you" | "done" | "failed" | "skipped";
export type WorkflowRunStatus = "running" | "done" | "failed" | "stopped";

/** A result that came down a line and waits at its box until the box runs. */
export interface WorkflowArrival {
  lineId: string;
  text: string;
  at: number;
}

export interface WorkflowRunBox {
  state: WorkflowBoxState;
  /** Times it ran in this run; a loop runs a box more than once. */
  visits: number;
  /** The output port its last result went down. */
  output?: string;
  result?: string;
  /** While `needs-you`: what the bot asked. */
  question?: string;
  startedAt?: number;
  finishedAt?: number;
}

export interface WorkflowRunLogLine {
  at: number;
  boxId?: string;
  text: string;
}

/** One run of a workflow, stored on its own. Version 1. */
export interface WorkflowRun {
  version: 1;
  id: string;
  workflowId: string;
  workflowName: string;
  /** The bot that ran it, and the conversation the run is. */
  agentId: string;
  threadId: string;
  trigger: "button" | "schedule";
  status: WorkflowRunStatus;
  startedAt: number;
  finishedAt?: number;
  /** Why it failed or stopped, in words for the person. */
  reason?: string;
  /** The workflow as it was when the run started: later edits never change a run. */
  graph: WorkflowGraph;
  boxes: Record<string, WorkflowRunBox>;
  /** Results waiting at each box. */
  inbox: Record<string, WorkflowArrival[]>;
  /** Every line that fired, in order; a loop fires a line more than once. */
  fired: { lineId: string; at: number }[];
  /** The box whose turn runs now. `rootId` is its request's assignment once the turn started; `retried` once it was asked
   * again for the output it did not name. */
  current?: { boxId: string; since: number; rootId?: string; retried: boolean; arrivals: WorkflowArrival[] };
  log: WorkflowRunLogLine[];
  /** Box turns started in this run. */
  turns: number;
}

export const MAX_VISITS_PER_BOX = 10;
export const MAX_TURNS_PER_RUN = 50;
const RESULT_IN_PROMPT = 4_000;

const arrived = (inbox: WorkflowRun["inbox"]) => (boxId: string) => (inbox[boxId]?.length ?? 0) > 0;

/** Boxes reachable along lines from `from`, never passing through `without`. `from` itself counts as reached. */
export function reachable(lines: readonly WorkflowLine[], from: Iterable<string>, without: string): Set<string> {
  const seen = new Set<string>();
  const queue = [...from].filter((id) => id !== without);
  while (queue.length) {
    const id = queue.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const line of lines) if (line.from.box === id && line.to.box !== without) queue.push(line.to.box);
  }
  return seen;
}

/**
 * The join rule: a box may run once something arrived at it and every line into it has either fired or can no longer
 * fire, because its source cannot be reached from any box that still has work (one running or with results waiting)
 * without passing through this box. Oldest arrival first.
 */
export function readyBoxes(graph: WorkflowGraph, inbox: WorkflowRun["inbox"], runningBoxId?: string): string[] {
  const has = arrived(inbox);
  const live = graph.boxes.map((box) => box.id).filter((id) => has(id) || id === runningBoxId);
  const ready: { id: string; at: number }[] = [];
  for (const box of graph.boxes) {
    if (box.kind === "start" || box.id === runningBoxId || !has(box.id)) continue;
    const waiting = inbox[box.id]!;
    const still = reachable(graph.lines, live.filter((id) => id !== box.id), box.id);
    const blocked = graph.lines.some((line) => line.to.box === box.id && !waiting.some((one) => one.lineId === line.id) && still.has(line.from.box));
    if (!blocked) ready.push({ id: box.id, at: Math.min(...waiting.map((one) => one.at)) });
  }
  return ready.sort((a, b) => a.at - b.at).map((one) => one.id);
}

const OUTPUT_LINE = /^[\s>*_`]*output[\s*_`]*:[\s*_`]*(.+?)[\s*_`.]*$/i;

/** The output a reply named on its last `OUTPUT:` line, by name or id; undefined when it named none it has. */
export function chosenOutput(text: string, outputs: readonly { id: string; name: string }[]): string | undefined {
  const named = text.split(/\r?\n/).map((line) => OUTPUT_LINE.exec(line)?.[1]).filter((one): one is string => Boolean(one)).at(-1);
  if (!named) return undefined;
  const wanted = named.trim().replace(/^["'“]|["'”]$/g, "").toLowerCase();
  return outputs.find((one) => one.name.toLowerCase() === wanted || one.id.toLowerCase() === wanted)?.id;
}

/** The reply without its `OUTPUT:` line, for the next box to read. */
export function withoutOutputLine(text: string): string {
  return text.split(/\r?\n/).filter((line) => !OUTPUT_LINE.test(line)).join("\n").trim();
}

function clipped(text: string): string {
  return text.length > RESULT_IN_PROMPT ? `${text.slice(0, RESULT_IN_PROMPT)}…` : text;
}

export interface BoxPromptInput {
  workflowName: string;
  box: InstructionBox;
  graph: WorkflowGraph;
  arrivals: readonly WorkflowArrival[];
  /** The bot the step is handed to, when it is not the workflow's agent. */
  handTo?: { id: string; name: string };
}

/** The message the workflow's agent receives for one box. */
export function boxPrompt({ workflowName, box, graph, arrivals, handTo }: BoxPromptInput): string {
  const titleOf = (id: string) => graph.boxes.find((one) => one.id === id)?.title ?? id;
  const parts = [`Workflow "${workflowName}", step "${box.title}".`, "", box.instruction.trim()];
  const results = arrivals.filter((one) => one.text.trim());
  if (results.length) {
    parts.push("", "Results from earlier steps:");
    for (const one of results) {
      const line = graph.lines.find((each) => each.id === one.lineId);
      parts.push(`--- From "${line ? titleOf(line.from.box) : "an earlier step"}" ---`, clipped(one.text.trim()));
    }
  }
  if (handTo) parts.push("", `Hand this step to ${handTo.name} (bot id ${handTo.id}) and wait for its result, then report that result.`);
  if (box.outputs.length > 1) {
    parts.push("", `When you finish, end your reply with one line naming where the result goes: OUTPUT: <${box.outputs.map((one) => one.name).join(" | ")}>`);
  }
  return parts.join("\n");
}

/** The follow-up sent once when a reply named no output. */
export function outputReminder(box: InstructionBox): string {
  return `Which way does this go? Reply with one line only: OUTPUT: <${box.outputs.map((one) => one.name).join(" | ")}>`;
}

const PLAN_STATE: Record<WorkflowBoxState, "done" | "doing" | "todo"> = {
  waiting: "todo", skipped: "todo", running: "doing", "needs-you": "doing", done: "done", failed: "todo",
};

/** The run as a checklist of its Instruction boxes, top to bottom on the canvas; skipped ones are left out once it ended. */
export function runPlan(run: Pick<WorkflowRun, "graph" | "boxes" | "status">): OfficePlan {
  const ended = run.status !== "running";
  const steps = run.graph.boxes
    .filter((box): box is InstructionBox => box.kind === "instruction")
    .toSorted((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    .flatMap((box) => {
      const state = run.boxes[box.id]?.state ?? "waiting";
      if (ended && (state === "waiting" || state === "skipped")) return [];
      return [{ text: box.title, state: PLAN_STATE[state] }];
    });
  return { steps, done: steps.filter((step) => step.state === "done").length, total: steps.length };
}

/** A weekday schedule as a five-field cron expression. */
export function scheduleCron(schedule: WorkflowSchedule): { type: "cron"; expression: string; timeZone: string } {
  const [hour, minute] = schedule.time.split(":").map(Number) as [number, number];
  const days = [...new Set(schedule.days)].sort((a, b) => a - b);
  return { type: "cron", expression: `${minute} ${hour} * * ${days.length === 7 ? "*" : days.join(",")}`, timeZone: schedule.timeZone };
}

export const isInstruction = (box: WorkflowBox): box is InstructionBox => box.kind === "instruction";
