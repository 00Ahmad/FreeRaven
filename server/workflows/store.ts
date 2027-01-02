import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { WORKFLOW_ID, WORKFLOW_RUN_ID, workflowSchema, type Workflow } from "../../shared/workflows/format.ts";
import type { WorkflowRun } from "../../shared/workflows/run.ts";
import { writeFileAtomic } from "../atomic.ts";

export const RUNS_KEPT_PER_WORKFLOW = 30;

export const newWorkflowId = (): string => `wf-${randomBytes(8).toString("hex")}`;
export const newRunId = (): string => `wfr-${randomBytes(8).toString("hex")}`;

function readJson(path: string): unknown {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return undefined; }
}

function jsonFiles(dir: string): string[] {
  try { return readdirSync(dir).filter((name) => name.endsWith(".json")); } catch { return []; }
}

const isRun = (value: unknown): value is WorkflowRun =>
  Boolean(value) && typeof value === "object" && (value as WorkflowRun).version === 1 && WORKFLOW_RUN_ID.test(String((value as WorkflowRun).id));

/** Workflows under `<dataDir>/workflows`, their runs under `<dataDir>/workflow-runs`, one JSON file each. */
export function createWorkflowStore(dataDir: string) {
  const flows = join(dataDir, "workflows");
  const runsDir = join(dataDir, "workflow-runs");
  mkdirSync(flows, { recursive: true });
  mkdirSync(runsDir, { recursive: true });
  const runs = new Map<string, WorkflowRun>();
  for (const name of jsonFiles(runsDir)) {
    const run = readJson(join(runsDir, name));
    if (isRun(run)) runs.set(run.id, run);
  }

  function get(id: string): Workflow | undefined {
    if (!WORKFLOW_ID.test(id)) return undefined;
    const parsed = workflowSchema.safeParse(readJson(join(flows, `${id}.json`)));
    return parsed.success ? parsed.data : undefined;
  }

  function list(): Workflow[] {
    return jsonFiles(flows).flatMap((name) => {
      const flow = get(name.slice(0, -".json".length));
      return flow ? [flow] : [];
    }).sort((a, b) => a.createdAt - b.createdAt);
  }

  function save(workflow: Workflow): Workflow {
    const valid = workflowSchema.parse(workflow);
    writeFileAtomic(join(flows, `${valid.id}.json`), `${JSON.stringify(valid, null, 2)}\n`);
    return valid;
  }

  function remove(id: string): Workflow | undefined {
    const flow = get(id);
    if (flow) rmSync(join(flows, `${id}.json`), { force: true });
    return flow;
  }

  function runsOf(workflowId: string): WorkflowRun[] {
    return [...runs.values()].filter((run) => run.workflowId === workflowId).sort((a, b) => b.startedAt - a.startedAt);
  }

  function prune(workflowId: string): void {
    const ended = runsOf(workflowId).filter((run) => run.status !== "running");
    for (const run of ended.slice(RUNS_KEPT_PER_WORKFLOW)) {
      runs.delete(run.id);
      rmSync(join(runsDir, `${run.id}.json`), { force: true });
    }
  }

  function saveRun(run: WorkflowRun): void {
    runs.set(run.id, run);
    writeFileAtomic(join(runsDir, `${run.id}.json`), JSON.stringify(run));
    if (run.status !== "running") prune(run.workflowId);
  }

  return {
    get, list, save, remove, runsOf, saveRun,
    run: (id: string): WorkflowRun | undefined => runs.get(id),
    running: (): WorkflowRun[] => [...runs.values()].filter((run) => run.status === "running"),
    runIn: (threadId: string): WorkflowRun | undefined => [...runs.values()].find((run) => run.threadId === threadId),
  };
}

export type WorkflowStore = ReturnType<typeof createWorkflowStore>;
