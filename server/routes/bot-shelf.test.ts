import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { BOT_BUILDER_GREETING, createBotShelfRoutes } from "./bot-shelf.ts";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "shelf-route-")); dirs.push(dir);
  const bots: Record<string, unknown>[] = [], messages: Record<string, unknown>[] = [];
  const store = {
    bots,
    bot: (id: string) => bots.find((b) => b.id === id),
    createBot: (profile: Record<string, unknown>) => { const bot = { id: `b${bots.length + 1}`, threadId: `t${bots.length + 1}`, ...profile }; bots.push(bot); return bot; },
    appendMessage: (_thread: string, message: Record<string, unknown>) => { messages.push(message); return message; },
  };
  const route = createBotShelfRoutes({ store: store as never, dataDir: dir, wireBot: (bot) => bot });
  const call = async (method: string, path: string, body?: unknown) => {
    let out: { status: number; body: any } = { status: 0, body: null };
    const result = await route({ req: {} as never, res: {} as never, url: new URL(`http://x${path}`), path, method, auth: {} as never,
      json: ((_res: unknown, status: number, payload: unknown) => { out = { status, body: payload }; }) as never,
      readBody: (async () => body) as never });
    return result === undefined ? out : null;
  };
  return { dir, bots, messages, call };
}

describe("bot shelf routes", () => {
  it("gives the code studio the bot's own folder, or the folder its conversation writes to", async () => {
    const { dir, bots, call } = setup();
    bots.push({ id: "own", threadId: "t1", cwd: join(dir, "prog") }, { id: "chatty", threadId: "t2" });
    expect((await call("GET", "/api/code-studio/own/folder"))?.body.folder).toBe(join(dir, "prog"));
    const folder = (await call("GET", "/api/code-studio/chatty/folder"))?.body.folder;
    expect(folder).toBe(join(dir, "task-workspaces", "chatty", "t2"));
    expect((await call("GET", "/api/code-studio/nobody/folder"))?.status).toBe(404);
  });
  it("opens one Bot Builder that asks which kind first", async () => {
    const { bots, messages, call } = setup();
    expect((await call("POST", "/api/bot-builder"))?.body.created).toBe(true);
    expect((await call("POST", "/api/bot-builder"))?.body.created).toBe(false);
    expect(bots).toHaveLength(1);
    expect(messages).toEqual([{ role: "bot", kind: "text", text: BOT_BUILDER_GREETING }]);
    expect(BOT_BUILDER_GREETING).toMatch(/chat bot.*code bot/);
  });
  it("publishes a chat bot and adds it back as a new bot", async () => {
    const { bots, call } = setup();
    bots.push({ id: "src", threadId: "t0", name: "Tutor", title: "Helps", description: "d", soul: "Be kind.", color: "blue" });
    const published = await call("POST", "/api/bot-shelf", { botId: "src", kind: "chat" });
    expect(published?.status).toBe(200);
    const id = published!.body.bot.id;
    expect((await call("GET", "/api/bot-shelf"))?.body.bots).toHaveLength(1);
    const added = await call("POST", `/api/bot-shelf/${id}/install`);
    expect(added?.body.bot).toMatchObject({ name: "Tutor", soul: "Be kind." });
    expect(bots).toHaveLength(2);
    expect((await call("DELETE", `/api/bot-shelf/${id}`))?.status).toBe(200);
    expect((await call("GET", "/api/bot-shelf"))?.body.bots).toEqual([]);
  });
  it("publishes a code bot with its files and no secrets, and restores them in a new folder", async () => {
    const { dir, bots, call } = setup();
    const folder = join(dir, "prog"); mkdirSync(folder);
    writeFileSync(join(folder, "bot.js"), "console.log('hi')"); writeFileSync(join(folder, ".env"), "TOKEN=secret");
    bots.push({ id: "src", threadId: "t0", name: "Coder", title: "", description: "", soul: "Run bot.js.", color: "teal", cwd: folder });
    const published = await call("POST", "/api/bot-shelf", { botId: "src", kind: "code" });
    expect(published?.body.skipped).toContain(".env");
    const added = await call("POST", `/api/bot-shelf/${published!.body.bot.id}/install`);
    const cwd = added!.body.bot.cwd as string;
    expect(readFileSync(join(cwd, "bot.js"), "utf8")).toBe("console.log('hi')");
    expect(() => readFileSync(join(cwd, ".env"))).toThrow();
  });
  it("answers 404 for a missing bot and a missing entry", async () => {
    const { call } = setup();
    expect((await call("POST", "/api/bot-shelf", { botId: "nope", kind: "chat" }))?.status).toBe(404);
    expect((await call("POST", "/api/bot-shelf/abc/install"))?.status).toBe(404);
  });
});
