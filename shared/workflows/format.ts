import { z } from "zod";

import { TIME } from "../routine-schedule-schema.ts";

export const WORKFLOW_ID = /^wf-[a-z0-9]{8,40}$/;
export const WORKFLOW_RUN_ID = /^wfr-[a-z0-9]{8,40}$/;
export const MAX_BOXES = 60;
export const MAX_LINES = 200;
export const MAX_PORTS = 8;
export const MAX_INSTRUCTION = 8_000;

const partId = z.string().min(1).max(64).regex(/^[\w-]+$/);
const title = z.string().trim().min(1).max(80);
const point = z.object({ x: z.number().finite().min(-100_000).max(100_000), y: z.number().finite().min(-100_000).max(100_000) });
const port = z.object({ id: partId, name: z.string().trim().min(1).max(60) });
const ports = z.array(port).min(1).max(MAX_PORTS);

/** When a Start box starts the workflow on its own: on these weekdays (0 is Sunday) at this wall-clock time in `timeZone`. */
export const workflowScheduleSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  time: z.string().regex(TIME),
  timeZone: z.string().trim().min(1).max(128),
});
export type WorkflowSchedule = z.infer<typeof workflowScheduleSchema>;

const startBox = z.object({
  id: partId, kind: z.literal("start"), at: point, title, outputs: ports,
  /** The Run button starts it. */
  runButton: z.boolean(),
  schedule: workflowScheduleSchema.optional(),
});
const instructionBox = z.object({
  id: partId, kind: z.literal("instruction"), at: point, title,
  instruction: z.string().max(MAX_INSTRUCTION),
  /** The bot that does this step; "" is the workflow's agent. */
  botId: z.string().max(128),
  inputs: ports, outputs: ports,
});
const endBox = z.object({ id: partId, kind: z.literal("end"), at: point, title, inputs: ports });

export const workflowBoxSchema = z.discriminatedUnion("kind", [startBox, instructionBox, endBox]);
export type WorkflowBox = z.infer<typeof workflowBoxSchema>;
export type StartBox = z.infer<typeof startBox>;
export type InstructionBox = z.infer<typeof instructionBox>;
export type EndBox = z.infer<typeof endBox>;

export const workflowLineSchema = z.object({
  id: partId,
  from: z.object({ box: partId, port: partId }),
  to: z.object({ box: partId, port: partId }),
});
export type WorkflowLine = z.infer<typeof workflowLineSchema>;

/** The boxes and the lines between them. */
export const workflowGraphSchema = z.object({
  boxes: z.array(workflowBoxSchema).max(MAX_BOXES),
  lines: z.array(workflowLineSchema).max(MAX_LINES),
}).superRefine((graph, ctx) => {
  const problem = graphShapeProblem(graph);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});
export type WorkflowGraph = z.infer<typeof workflowGraphSchema>;

/** A saved workflow, one file per workflow. Version 1. */
export const workflowSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(WORKFLOW_ID),
  name: z.string().trim().min(1).max(80),
  /** The bot that runs the workflow and whose conversation each run is. */
  agentId: z.string().min(1).max(128),
  /** Off stops its schedule; the Run button still works. */
  on: z.boolean(),
  graph: workflowGraphSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export type Workflow = z.infer<typeof workflowSchema>;

function portsOf(box: WorkflowBox, side: "in" | "out"): readonly { id: string }[] {
  if (side === "out") return box.kind === "end" ? [] : box.outputs;
  return box.kind === "start" ? [] : box.inputs;
}

/** Why a graph cannot be stored, or null. Shape only: a draft may still miss parts a run needs (see `runProblems`). */
export function graphShapeProblem(graph: { boxes: readonly WorkflowBox[]; lines: readonly WorkflowLine[] }): string | null {
  const boxes = new Map<string, WorkflowBox>();
  for (const box of graph.boxes) {
    if (boxes.has(box.id)) return `Two boxes share the id ${box.id}.`;
    boxes.set(box.id, box);
    for (const side of ["in", "out"] as const) {
      const ids = portsOf(box, side).map((one) => one.id);
      if (new Set(ids).size !== ids.length) return `${box.title} has two connectors with the same id.`;
    }
  }
  if (graph.boxes.filter((box) => box.kind === "start").length > 1) return "A workflow has one Start box.";
  const lineIds = new Set<string>();
  const joins = new Set<string>();
  for (const line of graph.lines) {
    if (lineIds.has(line.id)) return `Two lines share the id ${line.id}.`;
    lineIds.add(line.id);
    const from = boxes.get(line.from.box);
    const to = boxes.get(line.to.box);
    if (!from || !portsOf(from, "out").some((one) => one.id === line.from.port)) return "A line starts at a connector that is gone.";
    if (!to || !portsOf(to, "in").some((one) => one.id === line.to.port)) return "A line ends at a connector that is gone.";
    const join = JSON.stringify([line.from, line.to]);
    if (joins.has(join)) return "Two lines join the same connectors.";
    joins.add(join);
  }
  return null;
}

/** What a run of the workflow needs that it lacks, in words for the person; empty when it can run. */
export function runProblems(workflow: Pick<Workflow, "graph" | "agentId">, botExists: (id: string) => boolean): string[] {
  const { boxes, lines } = workflow.graph;
  const problems: string[] = [];
  if (!botExists(workflow.agentId)) problems.push("This workflow needs an agent.");
  const start = boxes.find((box) => box.kind === "start");
  if (!start) problems.push("Add a Start box.");
  if (!boxes.some((box) => box.kind === "end")) problems.push("Add an End box.");
  for (const box of boxes) {
    if (box.kind !== "instruction") continue;
    if (!box.instruction.trim()) problems.push(`Write the instruction in ${box.title}.`);
    if (box.botId && !botExists(box.botId)) problems.push(`Pick a bot for ${box.title}: its bot was removed.`);
    if (!lines.some((line) => line.to.box === box.id)) problems.push(`Connect something into ${box.title}.`);
  }
  if (start && !lines.some((line) => line.from.box === start.id)) problems.push("Connect the Start box to a box.");
  return problems;
}
