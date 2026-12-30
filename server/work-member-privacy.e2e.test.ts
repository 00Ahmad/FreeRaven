// Real server, the scripted fake engine and an email sign-in list naming one admin and two members, whose sessions are
// issued before boot. Admin-only bots do work about salaries; a member starts work of their own. What each member reads
// from the board and the team map names only what they may open, and each reader's version is their own.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlFr } from "../scripts/control-fr.ts";
import { request } from "../scripts/mcp-server.ts";
import type { OfficeWorkRow, OfficeWorkView } from "../shared/office-work.ts";
import { WORK_CHANGED_FRAME } from "../shared/work-live.ts";
import { SessionRegistry } from "./sessions.ts";
import { openSse } from "./testing/sse.ts";

const BOSS = "boss@example.test", ADA = "ada@example.test", BOB = "bob@example.test";

it("shows a member no row, title, thread or bot they cannot open, on /api/work and /api/team-map, with versions of their own", async () => {
  const tokens: Record<string, string> = {};
  const session = await launchVerificationServer({ ...process.env }, undefined, undefined, undefined, undefined, { scripted: true }, [], undefined, undefined, (config, dataDir) => {
    config.signIn = { admins: [BOSS], members: [ADA, BOB] };
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ADA, BOB]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    registry.close();
  });
  const { url, dataDir } = session.info;
  const cli = (...args: string[]) => runControlFr(args, { env: { FREERAVEN_URL: url } }) as Promise<any>;
  const as = (email: string, path: string, init: RequestInit = {}) => fetch(`${url}${path}`, {
    ...init, headers: { authorization: `Bearer ${tokens[email]}`, ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers as Record<string, string> | undefined) },
  });
  const events = await openSse(`${url}/api/events`, { origin: url });
  async function board<T>(found: (rows: OfficeWorkRow[]) => T | undefined): Promise<T> {
    for (;;) {
      const seen = events.frames.length;
      const view = (await request("/api/work?range=week", {}, url)) as OfficeWorkView;
      const rows = [...view.goals.flatMap((goal) => goal.rows), ...(view.singles ?? [])];
      const picked = found(rows);
      if (picked !== undefined) return picked;
      await events.until((frame) => frame.kind === WORK_CHANGED_FRAME && events.frames.indexOf(frame) >= seen, 30_000).catch(() => {
        throw new Error(`The board never got there: ${JSON.stringify(rows.map(({ id, botName, state, parentId, task }) => ({ id, botName, state, parentId, task })))}`);
      });
    }
  }
  try {
    const openLead = (await cli("new-bot", "--name", "Open lead", "--section", "Build")).bot;
    const openBuilder = (await cli("new-bot", "--name", "Open builder", "--section", "Build")).bot;
    const secretLead = (await cli("new-bot", "--name", "Payroll lead", "--section", "Payroll")).bot;
    const secretBuilder = (await cli("new-bot", "--name", "Payroll clerk", "--section", "Payroll")).bot;
    for (const bot of [secretLead, secretBuilder]) {
      const patched = await request(`/api/bots/${bot.id}`, { method: "PATCH", body: JSON.stringify({ visibility: "admins" }) }, url) as any;
      expect(patched.bot.visibility).toBe("admins");
    }
    writeFileSync(join(dataDir, "room-plan.json"), JSON.stringify({
      [openLead.id]: {
        steps: [
          { arguments: { bot_ids: [openBuilder.id], message: "Build the CSV export", thread: "new" } },
          { arguments: { bot_ids: [secretBuilder.id], message: "Check the salary bands for the CSV", thread: "new" } },
        ],
        reply: "Sent", resumeReply: "All back",
      },
      [openBuilder.id]: { reply: "CSV export built" },
      [secretLead.id]: { steps: [{ arguments: { bot_ids: [secretBuilder.id], message: "Rotate the salary keys", thread: "new" } }], reply: "Sent", resumeReply: "Keys rotated" },
      [secretBuilder.id]: { reply: "Salary work done" },
    }));

    expect((await as(ADA, `/api/bots/${openLead.id}/messages`, { method: "POST", body: JSON.stringify({ text: "Have the team build the CSV export.", threadId: openLead.activeTaskId }) })).status).toBe(202);
    await cli("send", "--bot", secretLead.id, "--task", secretLead.activeTaskId, "--text", "Rotate the salary keys.");
    const all = await board((rows) => {
      const done = (botId: string, text: string) => rows.some((row) => row.botId === botId && row.task.includes(text) && (row.state === "done" || row.state === "failed"));
      const settled = rows.every((row) => row.state === "done" || row.state === "failed" || row.state === "stopped");
      return settled && done(openBuilder.id, "Build the CSV export") && done(secretBuilder.id, "Rotate the salary keys") ? rows : undefined;
    });

    const secretRows = all.filter((row) => row.botId === secretLead.id || row.botId === secretBuilder.id);
    expect(secretRows.length).toBeGreaterThanOrEqual(2);
    const secrets = [secretLead.id, secretBuilder.id, secretLead.activeTaskId, ...secretRows.flatMap((row) => [row.id, row.threadId]), "salary", "Salary", "Payroll"];

    for (const reader of [ADA, BOB]) {
      for (const path of ["/api/work?range=week", "/api/work?range=all", "/api/team-map", "/api/team-map?past=1&range=all&since=0"]) {
        const response = await as(reader, path);
        expect(response.status, `${reader} ${path}`).toBe(200);
        const text = await response.text();
        for (const secret of secrets) expect(text.includes(secret), `${reader} ${path} names ${secret}`).toBe(false);
        const threadIds = [...new Set([...text.matchAll(/"threadId":"([^"]+)"/g)].map((match) => match[1]!))];
        for (const threadId of threadIds) expect((await as(reader, `/api/threads/${threadId}/messages?limit=1`)).status, `${reader} ${path} names ${threadId}`).toBe(200);
      }
    }

    const adaBoard = await (await as(ADA, "/api/work?range=week")).json() as OfficeWorkView;
    const adaRows = [...adaBoard.goals.flatMap((goal) => goal.rows), ...(adaBoard.singles ?? [])];
    expect(adaRows.some((row) => row.botId === openBuilder.id && row.task.includes("Build the CSV export"))).toBe(true);
    const adaMap = await (await as(ADA, "/api/team-map")).json() as { bots: Array<{ botId?: string; id?: string }> };
    expect(JSON.stringify(adaMap)).toContain(openBuilder.id);

    const tags: Record<string, string> = {};
    for (const reader of [BOSS, ADA, BOB]) for (const path of ["/api/work", "/api/team-map"]) {
      const response = await as(reader, path);
      tags[`${reader} ${path}`] = response.headers.get("etag")!;
      expect((await as(reader, path, { headers: { "if-none-match": tags[`${reader} ${path}`]! } })).status, `${reader} ${path} again`).toBe(304);
    }
    for (const path of ["/api/work", "/api/team-map"]) {
      const theirs = [BOSS, ADA, BOB].map((reader) => tags[`${reader} ${path}`]);
      expect(new Set(theirs).size, path).toBe(3);
      for (const reader of [ADA, BOB]) for (const other of [BOSS, ADA, BOB].filter((one) => one !== reader)) {
        const borrowed = await as(reader, path, { headers: { "if-none-match": tags[`${other} ${path}`]! } });
        expect(borrowed.status, `${reader} with ${other}'s tag on ${path}`).toBe(200);
        const text = await borrowed.text();
        for (const secret of secrets) expect(text.includes(secret)).toBe(false);
      }
    }

    const held = { work: tags[`${ADA} /api/work`]!, map: tags[`${ADA} /api/team-map`]! };
    for (const bot of [openLead, openBuilder]) {
      const patched = await request(`/api/bots/${bot.id}`, { method: "PATCH", body: JSON.stringify({ visibility: "admins" }) }, url) as any;
      expect(patched.bot.visibility).toBe("admins");
    }
    for (const [path, tag] of [["/api/work", held.work], ["/api/team-map", held.map]] as const) {
      const after = await as(ADA, path, { headers: { "if-none-match": tag } });
      expect(after.status, `${path} right after Ada lost the open bots`).toBe(200);
      const text = await after.text();
      for (const gone of [openBuilder.id, openLead.id, "Build the CSV export"]) expect(text.includes(gone), `${path} still names ${gone}`).toBe(false);
    }
  } finally {
    events.close();
    await session.close();
  }
}, 240_000);
