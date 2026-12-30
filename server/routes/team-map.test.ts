import { describe, expect, it } from "vitest";

import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import type { HandoffView, LiveHandoffEdge } from "../coordinator.ts";
import type { Assignment } from "../runtime/types.ts";
import { requiredScope, type RequestAuth } from "../request-auth.ts";
import type { BotRecord, GroupRecord } from "../store.ts";
import { recordedResponse } from "../testing/route-response.ts";
import { PASS, type RouteContext } from "./table.ts";
import { createTeamMapRoutes, type TeamMapRouteDeps } from "./team-map.ts";

const DAY = 86_400_000;

const bots = [
  { id: "lead", busy: true, tasks: [{ threadId: "t-lead", title: "Relaunch the website", busy: true, turnStartedAt: 500, createdAt: 100 }] },
  { id: "writer", busy: true, tasks: [{ threadId: "t-writer", title: "PRIVATE_TITLE", busy: true, turnStartedAt: 600, createdAt: 100 }] },
  { id: "idle", tasks: [{ threadId: "t-idle", title: "Yesterday's chat", createdAt: 100 }] },
  { id: "gone", hidden: true, tasks: [{ threadId: "t-gone", title: "Hidden bot", busy: true, createdAt: 100 }] },
] as unknown as BotRecord[];
const groups = [{ id: "dm", dm: true, memberIds: ["lead", "writer"], threadId: "t-dm", createdAt: 50 }] as unknown as GroupRecord[];
const edges: LiveHandoffEdge[] = [{ sourceBotId: "lead", targetBotId: "writer", state: "running", threadId: "t-writer" }];
const NOW = 40 * DAY;

interface Setup {
  readers?: Record<string, { email: string; opens: (threadId: string) => boolean }>;
  bots?: BotRecord[];
  groups?: GroupRecord[];
  edges?: LiveHandoffEdge[];
  rows?: Assignment[];
  lastRowAt?: (threadId: string) => number | undefined;
  stateSince?: (botId: string) => number | undefined;
}

function serve(opens: (threadId: string) => boolean, setup: Setup | Setup["readers"] = {}) {
  const given: Setup = "readers" in setup || "bots" in setup || "groups" in setup || "edges" in setup || "rows" in setup
    || "lastRowAt" in setup || "stateSince" in setup ? setup as Setup : { readers: setup as Setup["readers"] };
  const readers = given.readers ?? {};
  const mapBots = given.bots ?? bots;
  const plans: Array<[string, number]> = [];
  const viewers: Viewer[] = [];
  const offices: number[] = [];
  let generation = 0;
  const deps: TeamMapRouteDeps = {
    store: {
      bots: mapBots, groups: given.groups ?? groups,
      bot: (botId) => mapBots.find((bot) => bot.id === botId) ?? null,
      taskByThread: (botId, threadId) => mapBots.find((bot) => bot.id === botId)?.tasks?.find((task) => task.threadId === threadId),
      groupTaskByThread: () => undefined,
    },
    coordinator: {
      liveEdges: () => given.edges ?? edges,
      inThread: (threadId) => threadId === "t-lead" ? [{ createdAt: 400 } as HandoffView] : [],
      office: (since) => { offices.push(since); return given.rows ?? []; },
    },
    viewerFor: (auth) => ({ kind: "member", email: auth.kind === "session" ? readers[auth.session.id]?.email ?? "bob@example.test" : "" }),
    visibleTo: (viewer) => {
      viewers.push(viewer);
      const thread = Object.values(readers).find((reader) => reader.email === viewer.email)?.opens ?? opens;
      return { bot: () => true, group: () => true, thread } as unknown as VisibleSet;
    },
    lastRowAt: given.lastRowAt ?? (() => NOW - 100),
    planOf: (threadId, from) => { plans.push([threadId, from]); return { steps: [], done: 4, total: 7 }; },
    ...(given.stateSince ? { stateSince: given.stateSince } : {}),
    generation: () => generation,
    now: () => NOW,
  };
  const route = createTeamMapRoutes(deps);
  const answer = async (path: string, method: string, headers: Record<string, string>, sessionId: string) => {
    const sent = recordedResponse();
    const handled = await route({
      req: { headers }, res: sent.res, url: new URL(`http://x${path}`), path: new URL(`http://x${path}`).pathname, method,
      auth: { kind: "session", session: { id: sessionId }, via: "bearer", scopes: ["client"] } as unknown as RequestAuth,
      json: sent.json, readBody: async () => ({}),
    } as unknown as RouteContext);
    return handled === PASS ? PASS : sent;
  };
  const get = async (path = "/api/team-map", method = "GET") => {
    const sent = await answer(path, method, {}, "s-bob");
    return sent === PASS ? PASS : { status: sent.status!, body: sent.body as any };
  };
  const read = async (sessionId = "s-bob", ifNoneMatch?: string, path = "/api/team-map") =>
    await answer(path, "GET", ifNoneMatch ? { "if-none-match": ifNoneMatch } : {}, sessionId) as ReturnType<typeof recordedResponse>;
  return { get, read, plans, viewers, offices, changed: () => { generation += 1; } };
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
      range: "all",
      collaborations: [{ groupId: "dm", botIds: ["lead", "writer"], lastAt: NOW - 100 }],
      queued: [],
      running: [{ sourceBotId: "lead", targetBotId: "writer", threadId: "t-writer" }],
      lines: [{ sourceBotId: "lead", targetBotId: "writer", running: 1, queued: 0 }],
      bots: [
        { botId: "lead", state: "working", lastActiveAt: 100, failed: 0 },
        { botId: "writer", state: "working", failed: 0 },
        { botId: "idle", state: "idle", lastActiveAt: 100, failed: 0 },
      ],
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

  it("answers an unchanged read with 304 and no body, without reading visibility or plans again", async () => {
    const { read, plans, viewers } = serve(() => true);
    const first = await read();
    expect(first.status).toBe(200);
    const again = await read("s-bob", first.headers.etag);
    expect(again).toMatchObject({ status: 304, ended: true, headers: { etag: first.headers.etag } });
    expect("body" in again).toBe(false);
    expect(viewers).toHaveLength(1);
    expect(plans).toHaveLength(2);
  });

  it("answers 200 with a new version once what the reader sees changed", async () => {
    let opens: (threadId: string) => boolean = (threadId) => threadId === "t-lead";
    const server = serve((threadId) => opens(threadId));
    const first = await server.read();
    opens = () => true;
    server.changed();
    const next = await server.read("s-bob", first.headers.etag);
    expect(next.status).toBe(200);
    expect(next.headers.etag).not.toBe(first.headers.etag);
    expect((next.body as any).tasks.map((task: { botId: string }) => task.botId)).toEqual(["lead", "writer"]);
  });

  it("gives two readers with different access their own version, and neither sees the other's rows", async () => {
    const { read } = serve(() => true, {
      "s-ann": { email: "ann@example.test", opens: () => true },
      "s-bob": { email: "bob@example.test", opens: (threadId) => threadId !== "t-writer" },
    });
    const ann = await read("s-ann");
    const bob = await read("s-bob");
    expect(ann.headers.etag).not.toBe(bob.headers.etag);
    expect(JSON.stringify(ann.body)).toContain("PRIVATE_TITLE");
    expect(JSON.stringify(bob.body)).not.toContain("PRIVATE_TITLE");
    const bobWithAnnsTag = await read("s-bob", ann.headers.etag);
    expect(bobWithAnnsTag.status).toBe(200);
    expect(JSON.stringify(bobWithAnnsTag.body)).not.toContain("PRIVATE_TITLE");
    expect((await read("s-ann", bob.headers.etag)).status).toBe(200);
  });
});

describe("GET /api/team-map ranges, lines and health", () => {
  const dm = (id: string, a: string, b: string, lastAt: number) =>
    ({ id, dm: true, memberIds: [a, b], threadId: `t-${id}`, createdAt: lastAt } as unknown as GroupRecord);
  const row = (id: string, botId: string, fields: Partial<Assignment>) => ({
    id, rootId: id, assignee: { botId, destination: { threadId: `t-${id}` } }, status: "running", createdAt: 0, lastActivityAt: 0, ...fields,
  } as unknown as Assignment);

  it("answers 400 to a range, past or since it does not know", async () => {
    const { get } = serve(() => true);
    for (const query of ["range=year", "past=yes", "since=soon", "since=-5", "since=1.5"]) {
      expect(await get(`/api/team-map?${query}`)).toMatchObject({ status: 400, body: { error: expect.any(String) } });
    }
  });

  it("keeps two-bot chats to the range, the newest first and at most 40, and counts the rest", async () => {
    const many = Array.from({ length: 45 }, (_, i) => dm(`g${i}`, "lead", "writer", NOW - i * 1000));
    const chats = [...many, dm("old", "lead", "idle", NOW - 3 * DAY), dm("ancient", "lead", "idle", NOW - 60 * DAY)];
    const { get } = serve(() => true, { groups: chats, lastRowAt: () => undefined });
    const all = (await get()) as { body: any };
    expect(all.body.range).toBe("all");
    expect(all.body.collaborations).toHaveLength(40);
    expect(all.body.collaborations[0].groupId).toBe("g0");
    expect(all.body.moreCollaborations).toBe(6);
    const today = (await get("/api/team-map?range=today")) as { body: any };
    expect(today.body.collaborations).toHaveLength(40);
    expect(today.body.moreCollaborations).toBe(5);
    const past = (await get("/api/team-map?range=today&past=1")) as { body: any };
    expect(past.body.collaborations.map((chat: { groupId: string }) => chat.groupId).slice(-2)).toEqual(["old", "ancient"]);
    expect(past.body).not.toHaveProperty("moreCollaborations");
  });

  it("gives one line per direction with its running and queued counts, naming only a conversation the reader may open", async () => {
    const live: LiveHandoffEdge[] = [
      { sourceBotId: "lead", targetBotId: "writer", state: "queued", threadId: "t-q1" },
      { sourceBotId: "lead", targetBotId: "writer", state: "queued", threadId: "t-q2" },
      { sourceBotId: "writer", targetBotId: "lead", state: "running", threadId: "t-secret" },
      { sourceBotId: "lead", targetBotId: "gone", state: "running", threadId: "t-gone" },
    ];
    const answer = (await serve((threadId) => threadId !== "t-secret", { edges: live }).get()) as { body: any };
    expect(answer.body.lines).toEqual([
      { sourceBotId: "writer", targetBotId: "lead", running: 1, queued: 0 },
      { sourceBotId: "lead", targetBotId: "writer", running: 0, queued: 2, threadId: "t-q1" },
    ]);
  });

  it("tells dead from no signal, says since when, and counts failures in the range only", async () => {
    const health = [
      { id: "dead", activity: "dead", tasks: [] },
      { id: "quiet", activity: "no-signal", tasks: [{ threadId: "t-quiet", title: "x", createdAt: 10, updatedAt: NOW - 50 }] },
    ] as unknown as BotRecord[];
    const rows = [
      row("f1", "dead", { status: "failed", finishedAt: NOW - 1000 }),
      row("f2", "dead", { status: "failed", finishedAt: NOW - 2 * DAY }),
      row("f3", "outsider", { status: "failed", finishedAt: NOW - 1000 }),
    ];
    const server = serve((threadId) => threadId !== "t-quiet", { bots: health, groups: [], edges: [], rows, stateSince: (botId) => botId === "dead" ? NOW - 500 : undefined });
    const week = (await server.get("/api/team-map?range=week")) as { body: any };
    expect(week.body.bots).toEqual([
      { botId: "dead", state: "dead", stateSince: NOW - 500, failed: 2 },
      { botId: "quiet", state: "no-signal", failed: 0 },
    ]);
    const today = (await server.get("/api/team-map?range=today")) as { body: any };
    expect(today.body.bots[0].failed).toBe(1);
    expect(server.offices.at(-1)).toBe(NOW - DAY);
  });

  it("counts what finished, failed and came to need the person since the time the reader passes", async () => {
    const people = [{ id: "lead", activity: "waiting-on-you", tasks: [{ threadId: "t-ask2", title: "x", createdAt: 0, activity: "waiting-on-you" }] }] as unknown as BotRecord[];
    const rows = [
      row("done-new", "lead", { status: "completed", finishedAt: NOW - 100 }),
      row("done-old", "lead", { status: "completed", finishedAt: NOW - 5000 }),
      row("fail-new", "lead", { status: "failed", finishedAt: NOW - 100 }),
      row("ask1", "lead", { status: "needs_input", lastActivityAt: NOW - 200 }),
      row("ask2", "lead", { status: "running", lastActivityAt: NOW - 300 }),
      row("ask-old", "lead", { status: "needs_input", lastActivityAt: NOW - 5000 }),
      row("busy", "lead", { status: "running", lastActivityAt: NOW - 100 }),
    ];
    const server = serve(() => false, { bots: people, groups: [], edges: [], rows });
    const answer = (await server.get(`/api/team-map?since=${NOW - 1000}`)) as { body: any };
    expect(answer.body.sinceLooked).toEqual({ since: NOW - 1000, finished: 1, failed: 1, needYou: 2 });
    expect(JSON.stringify(answer.body)).not.toMatch(/done-new|ask1|t-ask2/);
    const long = (await server.get("/api/team-map?since=1")) as { body: any };
    expect(long.body.sinceLooked.since).toBe(NOW - 30 * DAY);
    expect((await server.get()) as { body: any }).not.toHaveProperty("body.sinceLooked");
  });

  it("keeps a version per range, past and since, and answers 304 to the same ask", async () => {
    const { read } = serve(() => true);
    const plain = await read();
    const week = await read("s-bob", plain.headers.etag, "/api/team-map?range=week");
    expect(week.status).toBe(200);
    const since = await read("s-bob", undefined, "/api/team-map?since=5");
    expect((await read("s-bob", since.headers.etag, "/api/team-map?since=5")).status).toBe(304);
    expect((await read("s-bob", since.headers.etag, "/api/team-map?since=6")).status).toBe(200);
    expect((await read("s-bob", plain.headers.etag, "/api/team-map?past=1")).status).toBe(200);
  });

  it("reads a 200-bot office once per change: one visibility set, one read of the work, one plan per bot on something", async () => {
    const office = Array.from({ length: 200 }, (_, i) => ({
      id: `b${i}`, busy: i % 2 === 0,
      tasks: Array.from({ length: 30 }, (_, t) => ({ threadId: `t${i}-${t}`, title: `Task ${t}`, busy: i % 2 === 0 && t === 0, turnStartedAt: 500 + t, createdAt: 100 })),
    })) as unknown as BotRecord[];
    const rows = office.flatMap((bot, i) => Array.from({ length: 10 }, (_, r) => ({
      id: `r${i}-${r}`, status: r % 3 ? "completed" : "failed", assignee: { botId: bot.id, destination: { threadId: `t${i}-0` } }, finishedAt: NOW - r, lastActivityAt: NOW - r,
    }))) as unknown as Assignment[];
    const { read, plans, viewers, offices, changed } = serve(() => true, { bots: office, rows, groups: [], edges: [] });
    const first = await read();
    expect(first.status).toBe(200);
    expect((first.body as { bots: unknown[] }).bots).toHaveLength(200);
    expect([viewers.length, offices.length, plans.length]).toEqual([1, 1, 100]);
    expect((await read("s-bob", first.headers.etag)).status).toBe(304);
    expect([viewers.length, offices.length, plans.length]).toEqual([1, 1, 100]);
    changed();
    await read("s-bob", first.headers.etag);
    expect([viewers.length, offices.length, plans.length]).toEqual([2, 2, 200]);
  });
});
