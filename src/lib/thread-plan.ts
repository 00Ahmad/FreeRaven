import type { Message } from "@/state/store";

export type PlanStepState = "done" | "doing" | "todo";

export interface PlanStep {
  text: string;
  state: PlanStepState;
}

export interface ThreadPlan {
  steps: PlanStep[];
  updatedAt: number;
}

type PlanMessage = Pick<Message, "at"> & { tool?: Pick<NonNullable<Message["tool"]>, "name" | "input"> };

const PLAN_TOOLS = new Set(["todowrite", "update_plan"]);
const ACP_PLAN_TITLE = /^Plan: \d+ of \d+ done/;
const CHECKLIST_LINE = /^- \[([ x~])\] (.+)$/i;
const MARKS: Record<string, PlanStepState> = { x: "done", "~": "doing", " ": "todo" };

/** Claude's TodoWrite, Codex's update_plan, and an ACP agent's "Plan: N of M done" line. */
export function isPlanStep(name: string): boolean {
  return PLAN_TOOLS.has(name.toLowerCase()) || ACP_PLAN_TITLE.test(name);
}

function stateOf(status: unknown): PlanStepState {
  if (status === "completed") return "done";
  return status === "in_progress" || status === "inProgress" ? "doing" : "todo";
}

function entriesOf(parsed: unknown): { entries: unknown[]; field: "content" | "step" } | null {
  if (Array.isArray(parsed)) return { entries: parsed, field: "content" };
  if (parsed === null || typeof parsed !== "object") return null;
  const fields = parsed as Record<string, unknown>;
  if (Array.isArray(fields.todos)) return { entries: fields.todos, field: "content" };
  if (Array.isArray(fields.plan)) return { entries: fields.plan, field: "step" };
  return null;
}

function stepsFromJson(input: string): PlanStep[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return null;
  }
  const list = entriesOf(parsed);
  if (!list) return null;
  return list.entries.flatMap((entry) => {
    const fields = entry !== null && typeof entry === "object" ? entry as Record<string, unknown> : {};
    const words = fields[list.field] ?? fields.content ?? fields.step;
    const text = typeof words === "string" ? words.replace(/\s+/g, " ").trim() : "";
    return text ? [{ text, state: stateOf(fields.status) }] : [];
  });
}

function stepsFromChecklist(input: string): PlanStep[] {
  return input.split(/\r?\n/).flatMap((line) => {
    const match = CHECKLIST_LINE.exec(line.trim());
    const text = match?.[2]!.trim();
    return match && text ? [{ text, state: MARKS[match[1]!.toLowerCase()]! }] : [];
  });
}

/** A step's detail: the checklist the server writes, or the engine's own list where no checklist could be made. */
export function planSteps(input: string | undefined): PlanStep[] {
  if (!input) return [];
  if (/^\s*[[{]/.test(input)) {
    const steps = stepsFromJson(input);
    if (steps) return steps;
  }
  return stepsFromChecklist(input);
}

export function latestPlan(messages: readonly PlanMessage[]): ThreadPlan | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!;
    if (message.tool && isPlanStep(message.tool.name)) return { steps: planSteps(message.tool.input), updatedAt: message.at };
  }
  return null;
}

export function planProgress(plan: ThreadPlan): { done: number; total: number } {
  return { done: plan.steps.filter((step) => step.state === "done").length, total: plan.steps.length };
}
