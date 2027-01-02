import { useSyncExternalStore } from "react";

import { api } from "@/state/api";
import { WORKFLOW_RUNS_PATH, WORKFLOWS_PATH, type WorkflowDetail, type WorkflowListItem, type WorkflowRunSummary } from "../../shared/workflows/api";
import type { Workflow, WorkflowGraph } from "../../shared/workflows/format";
import type { WorkflowRun } from "../../shared/workflows/run";

export type { Workflow, WorkflowDetail, WorkflowGraph, WorkflowListItem, WorkflowRun, WorkflowRunSummary };

export const workflowsListPath = WORKFLOWS_PATH;
export const workflowPath = (id: string) => `${WORKFLOWS_PATH}/${encodeURIComponent(id)}`;
export const workflowRunPath = (id: string) => `${WORKFLOW_RUNS_PATH}/${encodeURIComponent(id)}`;

const post = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export async function createWorkflow(name: string, agentId: string): Promise<Workflow> {
  return (await post<{ workflow: Workflow }>(WORKFLOWS_PATH, { name, agentId })).workflow;
}

export async function restoreWorkflow(workflow: Workflow): Promise<Workflow> {
  return (await post<{ workflow: Workflow }>(WORKFLOWS_PATH, { restore: workflow })).workflow;
}

export type WorkflowChange = Partial<Pick<Workflow, "name" | "agentId" | "on" | "graph">>;

export function changeWorkflow(id: string, change: WorkflowChange): Promise<WorkflowDetail> {
  return api<WorkflowDetail>(workflowPath(id), { method: "PATCH", body: JSON.stringify(change) });
}

export async function deleteWorkflow(id: string): Promise<Workflow> {
  return (await api<{ workflow: Workflow }>(workflowPath(id), { method: "DELETE" })).workflow;
}

export async function duplicateWorkflow(id: string): Promise<Workflow> {
  return (await post<{ workflow: Workflow }>(`${workflowPath(id)}/duplicate`)).workflow;
}

export async function runWorkflow(id: string, agentId?: string): Promise<WorkflowRun> {
  return (await post<{ run: WorkflowRun }>(`${workflowPath(id)}/run`, agentId ? { agentId } : {})).run;
}

export async function stopWorkflowRun(runId: string): Promise<WorkflowRun> {
  return (await post<{ run: WorkflowRun }>(`${workflowRunPath(runId)}/stop`)).run;
}

export type WorkflowsScreen = { kind: "list" } | { kind: "edit"; id: string } | { kind: "run"; id: string; runId: string };

const LIST: WorkflowsScreen = { kind: "list" };
let screen: WorkflowsScreen = LIST;
const watchers = new Set<() => void>();

export function showWorkflowsScreen(next: WorkflowsScreen): void {
  screen = next;
  for (const watch of watchers) watch();
}

export function useWorkflowsScreen(): WorkflowsScreen {
  return useSyncExternalStore(
    (watch) => { watchers.add(watch); return () => { watchers.delete(watch); }; },
    () => screen,
    () => LIST,
  );
}
