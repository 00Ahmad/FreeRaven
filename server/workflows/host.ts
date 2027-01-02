import { WORKFLOWS_CHANGED } from "../../shared/workflows/api.ts";
import { runPlan } from "../../shared/workflows/run.ts";
import type { OfficeWorkflowRun } from "../office-work/input.ts";
import type { RequestAuth } from "../request-auth.ts";
import { createWorkflowRoutes } from "./routes.ts";
import { createWorkflowRunner, type WorkflowRunnerDeps } from "./runner.ts";
import { createWorkflowSchedule } from "./schedule.ts";
import { createWorkflowStore } from "./store.ts";

const TICK_MS = 2_000;

export interface WorkflowsHostDeps extends Omit<WorkflowRunnerDeps, "store" | "changed" | "now"> {
  dataDir: string;
  mayUse(auth: RequestAuth, botId: string): boolean;
  broadcast(frame: { kind: typeof WORKFLOWS_CHANGED; runId?: string }): void;
  log(line: string): void;
  now?: () => number;
}

export function createWorkflowsHost(deps: WorkflowsHostDeps) {
  const now = deps.now ?? Date.now;
  const store = createWorkflowStore(deps.dataDir);
  const runner = createWorkflowRunner({ ...deps, store, now, changed: (run) => deps.broadcast({ kind: WORKFLOWS_CHANGED, runId: run.id }) });
  runner.recover();
  const schedule = createWorkflowSchedule({
    list: store.list, now,
    start: (workflow) => {
      const started = runner.start(workflow, { trigger: "schedule" });
      if ("error" in started) deps.log(`workflow ${workflow.id} did not start on schedule: ${started.error}`);
    },
  });
  let ticking = false;
  const tick = () => {
    if (ticking) return;
    ticking = true;
    schedule.tick();
    void runner.tick().catch((error: unknown) => deps.log(`workflow runner: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => { ticking = false; });
  };
  const timer = setInterval(tick, TICK_MS);
  timer.unref?.();

  return {
    routes: createWorkflowRoutes({
      store, runner, bot: deps.bot, mayUse: deps.mayUse, nextAt: schedule.nextAt, now,
      changed: () => deps.broadcast({ kind: WORKFLOWS_CHANGED }),
    }),
    workflowOf(threadId: string): OfficeWorkflowRun | undefined {
      const run = store.runIn(threadId);
      return run ? { id: run.workflowId, name: run.workflowName, runId: run.id, plan: runPlan(run) } : undefined;
    },
    nudge: tick,
    close: () => clearInterval(timer),
  };
}
