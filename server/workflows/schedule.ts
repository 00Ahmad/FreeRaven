import type { Workflow } from "../../shared/workflows/format.ts";
import { scheduleCron } from "../../shared/workflows/run.ts";
import { nextCronRuns } from "../../shared/routine-schedule.ts";

function scheduleOf(workflow: Workflow) {
  const start = workflow.graph.boxes.find((box) => box.kind === "start");
  return workflow.on && start?.kind === "start" ? start.schedule : undefined;
}

export function nextScheduledRun(workflow: Workflow, after: number): number | undefined {
  const schedule = scheduleOf(workflow);
  if (!schedule) return undefined;
  try { return nextCronRuns(scheduleCron(schedule), after, 1)[0]; } catch { return undefined; }
}

/** Starts each workflow that is on when its Start box's time comes. A time missed while the app was closed is skipped. */
export function createWorkflowSchedule(deps: { list(): Workflow[]; start(workflow: Workflow): void; now(): number }) {
  const due = new Map<string, { key: string; at: number | undefined }>();

  function tick(): void {
    const now = deps.now();
    const seen = new Set<string>();
    for (const workflow of deps.list()) {
      seen.add(workflow.id);
      const key = JSON.stringify([scheduleOf(workflow), workflow.agentId]);
      let entry = due.get(workflow.id);
      if (!entry || entry.key !== key) {
        entry = { key, at: nextScheduledRun(workflow, now) };
        due.set(workflow.id, entry);
      }
      if (entry.at === undefined || entry.at > now) continue;
      entry.at = nextScheduledRun(workflow, now);
      deps.start(workflow);
    }
    for (const id of due.keys()) if (!seen.has(id)) due.delete(id);
  }

  return { tick, nextAt: (id: string): number | undefined => due.get(id)?.at };
}
