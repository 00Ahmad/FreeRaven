import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";

import type { OfficeWorkView } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { requiredScope, type RequestAuth } from "../request-auth.ts";
import type { Assignment } from "../runtime/types.ts";
import { PASS, type RouteContext } from "./table.ts";
import { createWorkRoutes, type WorkRouteDeps } from "./work.ts";

const NOW = 100 * 86_400_000;
const row = (id: string, botId: string, patch: Partial<Assignment> = {}): Assignment => ({
  id, rootId: patch.parentId ? "root" : id, depth: patch.parentId ? 1 : 0, origin: { kind: "person", source: "chat" },
  requester: { kind: "person", threadId: "t-lead" }, assignee: { botId, destination: { kind: "work_thread", threadId: `t-${botId}` } },
  mode: "work", reply: "resume", brief: `Brief for ${botId}`, status: "running", level: "full", levelSource: "own",
  executions: 1, restarts: 0, createdAt: NOW - 1_000, lastActivityAt: NOW, result: "", rework: false, version: 1, ...patch,
});
const ROWS = [
  row("root", "lead", { status: "waiting" }),
  row("as-help", "helper", { parentId: "root", status: "completed", result: "Helped", finishedAt: NOW - 10 }),
  row("as-secret", "secret", { parentId: "root", status: "needs_input", question: "SECRET_QUESTION", brief: "SECRET_BRIEF" }),
];

function serve(patch: { hidden?: string[]; viewer?: Viewer; headers?: Record<string, string> } = {}) {
  const asked: Array<{ since: number }> = [];
  const viewers: Viewer[] = [];
  const deps: WorkRouteDeps = {
    store: { bot: (id: string) => ({ name: id[0]!.toUpperCase() + id.slice(1) }), taskByThread: () => undefined, groupTaskByThread: () => undefined } as unknown as WorkRouteDeps["store"],
    coordinator: { office: (since) => { asked.push({ since }); return ROWS; } },
    viewerFor: () => patch.viewer ?? { kind: "all" },
    visibleTo: (viewer) => { viewers.push(viewer); return { thread: (threadId: string) => !(patch.hidden ?? []).includes(threadId) } as VisibleSet; },
    planOf: () => ({ steps: [{ text: "Plan it", state: "done" }], done: 1, total: 1 }),
    now: () => NOW,
  };
  const route = createWorkRoutes(deps);
  const call = async (method: string, path: string) => {
    let answer: { status: number; body: unknown } | undefined;
    const ctx = {
      req: { headers: patch.headers ?? {} } as IncomingMessage, res: {} as ServerResponse, url: new URL(`http://x${path}`), path, method,
      auth: { kind: "loopback", scopes: ["client"] } as unknown as RequestAuth,
      json: (_res: ServerResponse, status: number, body: unknown) => { answer = { status, body }; },
      readBody: async () => ({}),
    } as unknown as RouteContext;
    const handled = await route(ctx);
    return handled === PASS ? PASS : answer!;
  };
  return { call, asked, viewers };
}

describe("GET /api/work", () => {
  it("is a client read, like a conversation's job", () => {
    expect(requiredScope("GET", "/api/work")).toBe("client");
    expect(requiredScope("GET", "/api/threads/t-1/job")).toBe("client");
    expect(requiredScope("POST", "/api/work")).toBe("admin");
  });

  it("answers only its own path and method", async () => {
    const { call } = serve();
    expect(await call("POST", "/api/work")).toBe(PASS);
    expect(await call("GET", "/api/work/x")).toBe(PASS);
  });

  it("reads the last day of the office's work and lists each goal with its rows and plan", async () => {
    const { call, asked } = serve();
    const answer = await call("GET", "/api/work") as { status: number; body: OfficeWorkView };
    expect(answer.status).toBe(200);
    expect(asked).toEqual([{ since: NOW - 86_400_000 }]);
    expect(answer.body.now).toBe(NOW);
    expect(answer.body.goals).toHaveLength(1);
    expect(answer.body.goals[0]).toMatchObject({ id: "root", lead: { botId: "lead", name: "Lead" }, state: "needs-you", hidden: 0, plan: { done: 1, total: 1 } });
    expect(answer.body.goals[0]!.rows.map((r) => r.botId)).toEqual(["lead", "helper", "secret"]);
  });

  it("filters through the reader's own visibility: a row they cannot open is counted, never described", async () => {
    const member: Viewer = { kind: "member", email: "bob@example.test" };
    const { call, viewers } = serve({ viewer: member, hidden: ["t-secret"] });
    const answer = await call("GET", "/api/work") as { status: number; body: OfficeWorkView };
    expect(viewers).toEqual([member]);
    expect(answer.body.goals[0]).toMatchObject({ hidden: 1, state: "waiting" });
    expect(answer.body.goals[0]!.rows.map((r) => r.botId)).toEqual(["lead", "helper"]);
    const sent = JSON.stringify(answer.body);
    for (const secret of ["SECRET_QUESTION", "SECRET_BRIEF", "t-secret", "as-secret", "Secret"]) expect(sent).not.toContain(secret);
  });

  it("leaves out a goal whose lead conversation the reader cannot open", async () => {
    const { call } = serve({ hidden: ["t-lead"] });
    const answer = await call("GET", "/api/work") as { status: number; body: OfficeWorkView };
    expect(answer.body.goals).toEqual([]);
    expect(JSON.stringify(answer.body)).not.toContain("Helped");
  });
});
