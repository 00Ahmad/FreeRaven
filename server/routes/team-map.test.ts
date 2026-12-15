import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";

import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import type { HandoffView, LiveHandoffEdge } from "../coordinator.ts";
import { requiredScope, type RequestAuth } from "../request-auth.ts";
import type { BotRecord, GroupRecord } from "../store.ts";
import { PASS, type RouteContext } from "./table.ts";
import { createTeamMapRoutes, type TeamMapRouteDeps } from "./team-map.ts";

const bots = [
  { id: "lead", tasks: [{ threadId: "t-lead", title: "Relaunch the website", busy: true, turnStartedAt: 500, createdAt: 100 }] },
  { id: "writer", tasks: [{ threadId: "t-writer", title: "PRIVATE_TITLE", busy: true, turnStartedAt: 600, createdAt: 100 }] },
  { id: "idle", tasks: [{ threadId: "t-idle", title: "Yesterday's chat", createdAt: 100 }] },
  { id: "gone", hidden: true, tasks: [{ threadId: "t-gone", title: "Hidden bot", busy: true, createdAt: 100 }] },
] as unknown as BotRecord[];
const groups = [{ id: "dm", dm: true, memberIds: ["lead", "writer"], threadId: "t-dm", createdAt: 50 }] as unknown as GroupRecord[];
const edges: LiveHandoffEdge[] = [{ sourceBotId: "lead", targetBotId: "writer", state: "running", threadId: "t-writer" }];

function serve(opens: (threadId: string) => boolean) {
  const plans: Array<[string, number]> = [];
  const viewers: Viewer[] = [];
  const deps: TeamMapRouteDeps = {
    store: { bots, groups },
    coordinator: {
      liveEdges: () => edges,
      inThread: (threadId) => threadId === "t-lead" ? [{ createdAt: 400 } as HandoffView] : [],
    },
    viewerFor: () => ({ kind: "member", email: "bob@example.test" }),
    visibleTo: (viewer) => {
      viewers.push(viewer);
      return { bot: () => true, group: () => true, thread: opens } as unknown as VisibleSet;
    },
    lastRowAt: () => 900,
    planOf: (threadId, from) => { plans.push([threadId, from]); return { steps: [], done: 4, total: 7 }; },
  };
  const route = createTeamMapRoutes(deps);
  const get = async (path = "/api/team-map", method = "GET") => {
    let answer: { status: number; body: any } | undefined;
    const handled = await route({
      req: { headers: {} }, res: {} as ServerResponse, url: new URL(`http://x${path}`), path, method,
      auth: { kind: "session", scopes: ["client"] } as unknown as RequestAuth,
      json: (_res: ServerResponse, status: number, body: unknown) => { answer = { status, body }; }, readBody: async () => ({}),
    } as unknown as RouteContext);
    return handled === PASS ? PASS : answer!;
  };
  return { get, plans, viewers };
}

describe("GET /api/team-map", () => {
  it("is still a client read", () => {
    expect(requiredScope("GET", "/api/team-map")).toBe("client");
  });

  it("answers only its own path", async () => {
    expect(await serve(() => true).get("/api/team-map", "POST")).toBe(PASS);
    expect(await serve(() => true).get("/api/team-maps")).toBe(PASS);
  });

  it("says what each bot is on, with its plan's progress, to a reader who may open that conversation", async () => {
    const { get, plans } = serve(() => true);
    const answer = await get() as { status: number; body: any };
    expect(answer.status).toBe(200);
    expect(answer.body.tasks).toEqual([
      { botId: "lead", threadId: "t-lead", task: "Relaunch the website", plan: { done: 4, total: 7 } },
      { botId: "writer", threadId: "t-writer", task: "PRIVATE_TITLE", plan: { done: 4, total: 7 } },
    ]);
    expect(plans).toEqual([["t-lead", 400], ["t-writer", 600]]);
  });

  it("keeps the rest of the map as it was, and names no conversation a reader may not open", async () => {
    const { get, plans, viewers } = serve((threadId) => threadId !== "t-writer");
    const answer = await get() as { status: number; body: any };
    expect(viewers).toEqual([{ kind: "member", email: "bob@example.test" }]);
    expect(answer.body).toEqual({
      collaborations: [{ groupId: "dm", botIds: ["lead", "writer"], lastAt: 900 }],
      queued: [],
      running: [{ sourceBotId: "lead", targetBotId: "writer", threadId: "t-writer" }],
      tasks: [{ botId: "lead", threadId: "t-lead", task: "Relaunch the website", plan: { done: 4, total: 7 } }],
    });
    expect(JSON.stringify(answer.body)).not.toContain("PRIVATE_TITLE");
    expect(plans.map(([threadId]) => threadId)).toEqual(["t-lead"]);
  });

  it("gives a reader who may open none of the conversations today's map, with no task", async () => {
    const answer = await serve(() => false).get() as { status: number; body: any };
    expect(answer.body.tasks).toEqual([]);
    expect(JSON.stringify(answer.body)).not.toMatch(/Relaunch|PRIVATE_TITLE|Yesterday|Hidden bot/);
  });
});
