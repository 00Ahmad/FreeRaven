import type { Workflow } from "./format.ts";
import type { WorkflowRun, WorkflowRunStatus } from "./run.ts";

export const WORKFLOWS_PATH = "/api/workflows";
export const WORKFLOW_RUNS_PATH = "/api/workflow-runs";
/** The window event the client raises when a workflow or run changed, and the live frame kind the server sends. */
export const WORKFLOWS_CHANGED = "workflows.changed";

export interface WorkflowRunSummary {
  id: string;
  status: WorkflowRunStatus;
  trigger: WorkflowRun["trigger"];
  agentId: string;
  threadId: string;
  startedAt: number;
  finishedAt?: number;
  reason?: string;
}

/** One row of GET /api/workflows. */
export interface WorkflowListItem {
  workflow: Workflow;
  /** The agent's name now; absent when the agent was removed and the workflow needs another. */
  agentName?: string;
  lastRun?: WorkflowRunSummary;
  /** When its schedule starts it next. */
  nextRunAt?: number;
  /** What a run needs that it lacks; empty when it can run. */
  problems: string[];
}

/** GET /api/workflows/:id. */
export interface WorkflowDetail extends WorkflowListItem {
  runs: WorkflowRunSummary[];
}

export const runSummary = (run: WorkflowRun): WorkflowRunSummary => ({
  id: run.id, status: run.status, trigger: run.trigger, agentId: run.agentId, threadId: run.threadId, startedAt: run.startedAt,
  ...(run.finishedAt !== undefined ? { finishedAt: run.finishedAt } : {}), ...(run.reason ? { reason: run.reason } : {}),
});
