import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { WorkflowDetail, WorkflowListItem } from "../../shared/workflows/api.ts";
import type { Workflow } from "../../shared/workflows/format.ts";
import { json, readBody } from "../harness/http.ts";
import type { RequestAuth } from "../request-auth.ts";
import { dispatchRoutes } from "../routes/table.ts";
import { createWorkflowRoutes } from "./routes.ts";
import { createWorkflowRunner } from "./runner.ts";
import { createWorkflowStore } from "./store.ts";

const servers: Server[] = [];
const folders: string[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const MEMBER: RequestAuth = { kind: "loopback", scopes: ["client"] } as RequestAuth;

async function serve() {
  const folder = mkdtempSync(join(tmpdir(), "fr-workflow-routes-"));
  folders.push(folder);
  const store = createWorkflowStore(folder);
  const bots = new Map([["agent", "Agent"], ["other", "Other"], ["hidden", "Hidden"]]);
  const runner = createWorkflowRunner({
    store, now: () => 5, bot: (id) => (bots.has(id) ? { id, name: bots.get(id)! } : undefined),
    openConversation: () => "thread-1", conversationExists: () => true, canStart: () => false,
    send: async () => "req-1", request: () => undefined, stopTurn: () => undefined, changed: () => undefined,
  });
  let changes = 0;
  const routes = [createWorkflowRoutes({
    store, runner, bot: (id) => (bots.has(id) ? { id, name: bots.get(id)! } : undefined), mayUse: (_auth, botId) => botId !== "hidden",
    nextAt: () => undefined, changed: () => { changes += 1; }, now: () => 5,
  })];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const handled = await dispatchRoutes(routes, { req, res, url, path: url.pathname, method: req.method ?? "GET", auth: MEMBER, json, readBody });
    if (!handled) json(res, 404, { from: "next handler" });
  });
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, method = "GET", body?: unknown) => {
    const response = await fetch(`${base}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }) });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  };
  return { call, store, bots, changes: () => changes };
}

describe("/api/workflows", () => {
  it("creates a ready-to-fill workflow, lists it, edits, duplicates, deletes and restores it", async () => {
    const { call, changes } = await serve();
    const made = await call("/api/workflows", "POST", { name: "Daily check", agentId: "agent" });
    expect(made.status).toBe(201);
    const flow = made.body.workflow as Workflow;
    expect(flow.graph.boxes.map((box) => box.kind)).toEqual(["start", "instruction", "end"]);
    const listed = (await call("/api/workflows")).body.workflows as WorkflowListItem[];
    expect(listed).toMatchObject([{ agentName: "Agent", problems: ["Write the instruction in Step 1."] }]);

    const graph = structuredClone(flow.graph);
    const step = graph.boxes[1]!;
    if (step.kind === "instruction") step.instruction = "Check Jira for updates.";
    const edited = await call(`/api/workflows/${flow.id}`, "PATCH", { name: "Morning check", on: false, graph });
    expect(edited.body).toMatchObject({ workflow: { name: "Morning check", on: false }, problems: [] });
    expect((await call(`/api/workflows/${flow.id}`, "PATCH", { graph: { boxes: graph.boxes, lines: [...graph.lines, graph.lines[0]] } })).status).toBe(400);

    const copy = await call(`/api/workflows/${flow.id}/duplicate`, "POST");
    expect(copy.body.workflow).toMatchObject({ name: "Morning check copy" });
    const removed = await call(`/api/workflows/${flow.id}`, "DELETE");
    expect((await call(`/api/workflows/${flow.id}`)).status).toBe(404);
    expect((await call("/api/workflows", "POST", { restore: removed.body.workflow })).status).toBe(201);
    expect(((await call(`/api/workflows/${flow.id}`)).body as unknown as WorkflowDetail).workflow.name).toBe("Morning check");
    expect(changes()).toBe(5);
  });

  it("runs a workflow, lists the run, and stops it", async () => {
    const { call } = await serve();
    const flow = (await call("/api/workflows", "POST", { name: "Daily", agentId: "agent" })).body.workflow as Workflow;
    expect((await call(`/api/workflows/${flow.id}/run`, "POST", {})).status).toBe(422);
    const graph = structuredClone(flow.graph);
    const step = graph.boxes[1]!;
    if (step.kind === "instruction") step.instruction = "Check Slack.";
    await call(`/api/workflows/${flow.id}`, "PATCH", { graph });
    const started = await call(`/api/workflows/${flow.id}/run`, "POST", { agentId: "other" });
    expect(started.status).toBe(201);
    const run = started.body.run as { id: string; agentId: string };
    expect(run.agentId).toBe("other");
    expect(((await call(`/api/workflows/${flow.id}`)).body as unknown as WorkflowDetail).runs).toMatchObject([{ id: run.id, status: "running" }]);
    expect((await call(`/api/workflow-runs/${run.id}/stop`, "POST")).body).toMatchObject({ run: { status: "stopped" } });
  });

  it("keeps a workflow whose agent the reader cannot use out of reach", async () => {
    const { call, store } = await serve();
    expect((await call("/api/workflows", "POST", { name: "Secret", agentId: "hidden" })).status).toBe(403);
    store.save({ version: 1, id: "wf-hidden01", name: "Secret", agentId: "hidden", on: true, graph: { boxes: [], lines: [] }, createdAt: 1, updatedAt: 1 });
    expect((await call("/api/workflows")).body.workflows).toEqual([]);
    expect((await call("/api/workflows/wf-hidden01")).status).toBe(404);
    expect((await call("/api/other")).body).toEqual({ from: "next handler" });
  });

  it("marks a workflow whose agent was removed as needing one", async () => {
    const { call, bots } = await serve();
    await call("/api/workflows", "POST", { name: "Daily", agentId: "other" });
    bots.delete("other");
    const [item] = (await call("/api/workflows")).body.workflows as WorkflowListItem[];
    expect(item!.agentName).toBeUndefined();
    expect(item!.problems[0]).toBe("This workflow needs an agent.");
  });
});
