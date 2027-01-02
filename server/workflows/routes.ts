import { z } from "zod";

import { runSummary, WORKFLOW_RUNS_PATH, WORKFLOWS_PATH, type WorkflowDetail, type WorkflowListItem } from "../../shared/workflows/api.ts";
import { runProblems, workflowGraphSchema, workflowSchema, type Workflow, type WorkflowGraph } from "../../shared/workflows/format.ts";
import type { RequestAuth } from "../request-auth.ts";
import { PASS, type RouteHandler } from "../routes/table.ts";
import type { WorkflowRunner } from "./runner.ts";
import { newWorkflowId, type WorkflowStore } from "./store.ts";

export interface WorkflowRouteDeps {
  store: WorkflowStore;
  runner: Pick<WorkflowRunner, "start" | "stop">;
  bot(id: string): { id: string; name: string } | undefined;
  /** Security invariant: a reader sees, changes and runs only workflows whose agent they may chat with. */
  mayUse(auth: RequestAuth, botId: string): boolean;
  nextAt(workflowId: string): number | undefined;
  changed(): void;
  now(): number;
}

const botId = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(80);
const createBody = z.union([
  z.object({ name, agentId: botId }).strict(),
  z.object({ restore: workflowSchema }).strict(),
]);
const patchBody = z.object({ name: name.optional(), agentId: botId.optional(), on: z.boolean().optional(), graph: workflowGraphSchema.optional() }).strict();
const runBody = z.object({ agentId: botId.optional() }).strict();

export function starterGraph(): WorkflowGraph {
  return {
    boxes: [
      { id: "start", kind: "start", at: { x: 40, y: 160 }, title: "Start", outputs: [{ id: "out", name: "Start" }], runButton: true },
      { id: "step-1", kind: "instruction", at: { x: 300, y: 140 }, title: "Step 1", instruction: "", botId: "",
        inputs: [{ id: "in", name: "In" }], outputs: [{ id: "out", name: "Done" }] },
      { id: "end", kind: "end", at: { x: 600, y: 160 }, title: "End", inputs: [{ id: "in", name: "In" }] },
    ],
    lines: [
      { id: "l-1", from: { box: "start", port: "out" }, to: { box: "step-1", port: "in" } },
      { id: "l-2", from: { box: "step-1", port: "out" }, to: { box: "end", port: "in" } },
    ],
  };
}

const ID_PART = /^\/([^/]+)(?:\/([a-z]+))?$/;

export function createWorkflowRoutes(deps: WorkflowRouteDeps): RouteHandler {
  const admin = (auth: RequestAuth) => auth.scopes.includes("admin");
  const mayOpen = (auth: RequestAuth, workflow: Workflow) => admin(auth) || deps.mayUse(auth, workflow.agentId);
  const exists = (id: string) => Boolean(deps.bot(id));

  function item(workflow: Workflow): WorkflowListItem {
    const lastRun = deps.store.runsOf(workflow.id)[0];
    const nextRunAt = deps.nextAt(workflow.id);
    const agentName = deps.bot(workflow.agentId)?.name;
    return {
      workflow, ...(agentName ? { agentName } : {}), ...(lastRun ? { lastRun: runSummary(lastRun) } : {}),
      ...(nextRunAt !== undefined ? { nextRunAt } : {}), problems: runProblems(workflow, exists),
    };
  }

  function detail(workflow: Workflow): WorkflowDetail {
    return { ...item(workflow), runs: deps.store.runsOf(workflow.id).map(runSummary) };
  }

  function saved(workflow: Workflow): Workflow {
    const flow = deps.store.save(workflow);
    deps.changed();
    return flow;
  }

  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path.startsWith(`${WORKFLOW_RUNS_PATH}/`)) {
      const [, runId, action] = ID_PART.exec(path.slice(WORKFLOW_RUNS_PATH.length)) ?? [];
      const run = runId ? deps.store.run(runId) : undefined;
      if (!run || !(admin(auth) || deps.mayUse(auth, run.agentId))) return json(res, 404, { error: "No such run." });
      if (!action && method === "GET") return json(res, 200, { run });
      if (action === "stop" && method === "POST") return json(res, 200, { run: deps.runner.stop(run.id) });
      return json(res, 405, { error: "Use GET, or POST …/stop." });
    }
    if (path !== WORKFLOWS_PATH && !path.startsWith(`${WORKFLOWS_PATH}/`)) return PASS;
    if (path === WORKFLOWS_PATH) {
      if (method === "GET") return json(res, 200, { workflows: deps.store.list().filter((flow) => mayOpen(auth, flow)).map(item) });
      if (method !== "POST") return json(res, 405, { error: "Use GET or POST." });
      const body = createBody.safeParse(await readBody(req));
      if (!body.success) return json(res, 400, { error: "Send a name and an agent." });
      if ("restore" in body.data) {
        const flow = body.data.restore;
        if (deps.store.get(flow.id)) return json(res, 409, { error: "That workflow is already here." });
        if (!mayOpen(auth, flow)) return json(res, 403, { error: "You cannot use this workflow's agent." });
        return json(res, 201, { workflow: saved({ ...flow, updatedAt: deps.now() }) });
      }
      const { agentId } = body.data;
      if (!exists(agentId) || !(admin(auth) || deps.mayUse(auth, agentId))) return json(res, 403, { error: "Pick an agent you can chat with." });
      const now = deps.now();
      const workflow: Workflow = { version: 1, id: newWorkflowId(), name: body.data.name, agentId, on: true, graph: starterGraph(), createdAt: now, updatedAt: now };
      return json(res, 201, { workflow: saved(workflow) });
    }
    const [, id, action] = ID_PART.exec(path.slice(WORKFLOWS_PATH.length)) ?? [];
    const workflow = id ? deps.store.get(id) : undefined;
    if (!workflow || !mayOpen(auth, workflow)) return json(res, 404, { error: "No such workflow." });
    if (action === "run") {
      if (method !== "POST") return json(res, 405, { error: "Use POST." });
      const body = runBody.safeParse(await readBody(req).catch(() => ({})));
      if (!body.success) return json(res, 400, { error: "Send an agent id, or nothing." });
      const agentId = body.data.agentId;
      if (agentId && !(admin(auth) || deps.mayUse(auth, agentId))) return json(res, 403, { error: "Pick an agent you can chat with." });
      const started = deps.runner.start(workflow, { trigger: "button", ...(agentId ? { agentId } : {}) });
      if ("error" in started) return json(res, started.status, { error: started.error });
      return json(res, 201, { run: started.run });
    }
    if (action === "duplicate") {
      if (method !== "POST") return json(res, 405, { error: "Use POST." });
      const now = deps.now();
      const copy: Workflow = { ...structuredClone(workflow), id: newWorkflowId(), name: `${workflow.name} copy`.slice(0, 80), createdAt: now, updatedAt: now };
      return json(res, 201, { workflow: saved(copy) });
    }
    if (action) return json(res, 404, { error: "No such workflow action." });
    if (method === "GET") return json(res, 200, detail(workflow));
    if (method === "DELETE") {
      const removed = deps.store.remove(workflow.id);
      deps.changed();
      return json(res, 200, { workflow: removed });
    }
    if (method !== "PATCH") return json(res, 405, { error: "Use GET, PATCH or DELETE." });
    const body = patchBody.safeParse(await readBody(req));
    if (!body.success) return json(res, 400, { error: body.error.issues[0]?.message ?? "That change is not valid." });
    const { agentId } = body.data;
    if (agentId && (!exists(agentId) || !(admin(auth) || deps.mayUse(auth, agentId)))) return json(res, 403, { error: "Pick an agent you can chat with." });
    const next: Workflow = {
      ...workflow, ...(body.data.name ? { name: body.data.name } : {}), ...(agentId ? { agentId } : {}),
      ...(body.data.on !== undefined ? { on: body.data.on } : {}), ...(body.data.graph ? { graph: body.data.graph } : {}), updatedAt: deps.now(),
    };
    return json(res, 200, detail(saved(next)));
  };
}
