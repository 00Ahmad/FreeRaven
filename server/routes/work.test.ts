import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";

import type { OfficeWorkView } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { requiredScope, type RequestAuth } from "../request-auth.ts";
import type { Assignment } from "../runtime/types.ts";
import type { Message } from "../store.ts";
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

const CARD = { id: "m1", parentId: null, at: NOW, role: "bot", kind: "options", card: { title: "Approval needed", subtitle: "SECRET_COMMAND", options: ["Allow", "Deny"], requestId: "r1", requestType: "question" } } as Message;

function serve(patch: { mayAnswer?: WorkRouteDeps["mayAnswer"]; hidden?: string[]; viewer?: Viewer; headers?: Record<string, string> } = {}) {
  const asked: Array<{ since: number }> = [];
  const viewers: Viewer[] = [];
  const paths: string[] = [];
  const plans: Array<[string, number | undefined]> = [];
  const deps: WorkRouteDeps = {
    store: { bot: (id: string) => ({ name: id[0]!.toUpperCase() + id.slice(1), section: ` ${id} office ` }), activePath: (threadId: string) => { paths.push(threadId); return [CARD]; }, taskByThread: () => undefined, groupTaskByThread: () => undefined } as unknown as WorkRouteDeps["store"],
    coordinator: { office: (since) => { asked.push({ since }); return ROWS; } },
    viewerFor: () => patch.viewer ?? { kind: "all" },
    visibleTo: (viewer) => { viewers.push(viewer); return { thread: (threadId: string) => !(patch.hidden ?? []).includes(threadId) } as VisibleSet; },
    planOf: (threadId, _from, until) => { plans.push([threadId, until]); return { steps: [{ text: "Plan it", state: "done" }], done: 1, total: 1 }; },
    ...(patch.mayAnswer ? { mayAnswer: patch.mayAnswer } : {}),
    now: () => NOW,
  };
  const route = createWorkRoutes(deps);
  const call = async (method: string, path: string) => {
    let answer: { status: number; body: unknown } | undefined;
    const ctx = {
      req: { headers: patch.headers ?? {} } as IncomingMessage, res: {} as ServerResponse, url: new URL(`http://x${path}`), path: path.split("?")[0], method,
      auth: { kind: "loopback", scopes: ["client"] } as unknown as RequestAuth,
      json: (_res: ServerResponse, status: number, body: unknown) => { answer = { status, body }; },
      readBody: async () => ({}),
    } as unknown as RouteContext;
    const handled = await route(ctx);
    return handled === PASS ? PASS : answer!;
  };
  return { call, asked, viewers, paths, plans };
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

  it("reaches back a day, a week or 30 days, and refuses any other range", async () => {
    const { call, asked } = serve();
    for (const range of ["today", "week", "all"]) expect(await call("GET", `/api/work?range=${range}`)).toMatchObject({ status: 200 });
    expect(asked.map(({ since }) => (NOW - since) / 86_400_000)).toEqual([1, 7, 30]);
    for (const range of ["year", "", "TODAY"]) expect(await call("GET", `/api/work?range=${range}`)).toEqual({ status: 400, body: { error: "range must be one of today, week, all" } });
    expect(asked).toHaveLength(3);
  });

  it("reads an ended row's plan once and an open one's every time", async () => {
    const { call, plans } = serve();
    await call("GET", "/api/work");
    await call("GET", "/api/work");
    expect(plans.filter(([threadId]) => threadId === "t-helper")).toEqual([["t-helper", NOW - 10]]);
    expect(plans.filter(([threadId]) => threadId === "t-lead").every(([, until]) => until === undefined)).toBe(true);
    expect(plans.filter(([threadId]) => threadId === "t-lead")).toHaveLength(4);
  });

  it("offers a card only where this reader may settle it, and reads only the conversation that waits", async () => {
    const rowsOf = async (server: ReturnType<typeof serve>) => (await server.call("GET", "/api/work") as { body: OfficeWorkView }).body.goals[0]!.rows;
    const free = serve();
    expect((await rowsOf(free))[2]).toMatchObject({ department: "secret office", ask: { kind: "question", threadId: "t-secret", requestId: "r1" } });
    expect(free.paths).toEqual(["t-secret"]);
    const kept = serve({ mayAnswer: (_auth, threadId, requestId) => !(threadId === "t-secret" && requestId === "r1") });
    expect((await rowsOf(kept))[2]!.ask).toMatchObject({ kind: "open", why: "question" });
  });

  it("filters through the reader's own visibility: a row they cannot open is counted, never described", async () => {
    const member: Viewer = { kind: "member", email: "bob@example.test" };
    const { call, viewers, paths, plans } = serve({ viewer: member, hidden: ["t-secret"] });
    const answer = await call("GET", "/api/work") as { status: number; body: OfficeWorkView };
    expect(viewers).toEqual([member]);
    expect(answer.body.goals[0]).toMatchObject({ hidden: 1, state: "waiting" });
    expect(answer.body.goals[0]!.rows.map((r) => r.botId)).toEqual(["lead", "helper"]);
    const sent = JSON.stringify(answer.body);
    expect(paths).toEqual([]);
    expect(plans.map(([threadId]) => threadId)).not.toContain("t-secret");
    for (const secret of ["SECRET_COMMAND", "secret office", "SECRET_QUESTION", "SECRET_BRIEF", "t-secret", "as-secret", "Secret"]) expect(sent).not.toContain(secret);
  });

  it("leaves out a goal whose lead conversation the reader cannot open", async () => {
    const { call } = serve({ hidden: ["t-lead"] });
    const answer = await call("GET", "/api/work") as { status: number; body: OfficeWorkView };
    expect(answer.body.goals).toEqual([]);
    expect(JSON.stringify(answer.body)).not.toContain("Helped");
  });
});
