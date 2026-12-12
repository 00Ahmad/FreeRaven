// The Bot Builder's routes. GET /api/bot-shelf lists published bots; POST publishes one of your bots; POST
// /api/bot-shelf/:id/install makes a new bot from a shelf entry; DELETE removes an entry; POST /api/bot-builder opens
// (making it the first time) the Bot Builder bot you chat with. Admin scope, so a bot's own shell never reaches them.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

import { createBotShelf, readCodeFolder, writeCodeFolder, type ShelfKind } from "../bot-shelf.ts";
import type { BotRecord, Store } from "../store.ts";
import { PASS, type RouteHandler } from "./pass.ts";

export const BOT_BUILDER_MARK = "bot-builder:v1";
export const BOT_BUILDER_SOUL = [
  "You are the Bot Builder. You help the person make a new bot by chatting: a chat bot (no code) or a code bot (a small program in its own folder), whichever fits what they want.",
  "Follow the bot-builder skill. Start by asking whether they want a chat bot (no code) or a code bot (a small program). Ask few questions, build the smallest working version, run it, show the real result, and improve it with them.",
  "When they are happy, offer to save the bot to the Bot Library (the Publish button on the Bot Builder screen). Never put passwords or tokens in a bot.",
].join("\n");

export const BOT_BUILDER_GREETING = "Hi, I am the Bot Builder. Do you want a chat bot (no code) or a code bot (a small program)? Not sure? Tell me what the bot should do and I will suggest one.";

export interface BotShelfRouteDeps {
  store: Pick<Store, "bot" | "bots" | "createBot" | "appendMessage">;
  dataDir: string;
  wireBot(bot: BotRecord): unknown;
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "bot";

export function createBotShelfRoutes(deps: BotShelfRouteDeps): RouteHandler {
  const shelf = createBotShelf(join(deps.dataDir, "bot-shelf"));
  const summary = (bot: ReturnType<typeof shelf.get> & object) => ({ id: bot.id, kind: bot.kind, name: bot.name, title: bot.title, description: bot.description, color: bot.color, files: bot.files.length, publishedAt: bot.publishedAt });
  return async ({ req, res, path, method, json, readBody }) => {
    if (path === "/api/bot-builder" && method === "POST") {
      const existing = deps.store.bots.find((bot) => bot.description === BOT_BUILDER_MARK);
      let bot = existing;
      if (!bot) {
        bot = deps.store.createBot({ name: "Bot Builder", title: "Makes bots with you", description: BOT_BUILDER_MARK, soul: BOT_BUILDER_SOUL, color: "purple" }, { seedMessages: false });
        deps.store.appendMessage(bot.threadId, { role: "bot", kind: "text", text: BOT_BUILDER_GREETING });
      }
      return json(res, 200, { bot: deps.wireBot(bot), created: !existing });
    }
    // The folder the code studio's editor opens: the bot's own program folder, or the folder its conversation writes files to.
    const studio = /^\/api\/code-studio\/([\w-]+)\/folder$/.exec(path);
    if (studio && method === "GET") {
      const bot = deps.store.bot(studio[1]!);
      if (!bot) return json(res, 404, { error: "That bot is gone." });
      const folder = bot.cwd ? resolve(bot.cwd) : join(deps.dataDir, "task-workspaces", bot.id, bot.threadId);
      try { mkdirSync(folder, { recursive: true }); } catch (cause) { return json(res, 500, { error: cause instanceof Error ? cause.message : String(cause) }); }
      return json(res, 200, { folder });
    }
    if (path === "/api/bot-shelf" && method === "GET") return json(res, 200, { bots: shelf.list().map(summary) });
    if (path === "/api/bot-shelf" && method === "POST") {
      const body = await readBody(req, 8192).catch(() => null) as { botId?: unknown; kind?: unknown; folder?: unknown } | null;
      const source = body && typeof body.botId === "string" ? deps.store.bot(body.botId) : null;
      if (!source) return json(res, 404, { error: "Pick one of your bots to publish." });
      const kind: ShelfKind = body?.kind === "code" ? "code" : "chat";
      let files: { path: string; content: string }[] = [], skipped: string[] = [];
      if (kind === "code") {
        const folder = typeof body?.folder === "string" && body.folder ? body.folder : source.cwd;
        if (!folder) return json(res, 400, { error: "A code bot needs the folder its program lives in." });
        ({ files, skipped } = readCodeFolder(resolve(folder)));
        if (!files.length) return json(res, 400, { error: "That folder has no files to publish." });
      }
      const published = shelf.publish({ kind, name: source.name, title: source.title ?? "", description: source.description ?? "", soul: source.soul ?? "", color: source.color, files });
      return json(res, 200, { bot: summary(published), skipped });
    }
    const match = /^\/api\/bot-shelf\/([\w-]+)(\/install)?$/.exec(path);
    if (!match) return PASS;
    const entry = shelf.get(match[1]!);
    if (!entry) return json(res, 404, { error: "That bot is no longer in the library." });
    if (match[2] && method === "POST") {
      let cwd: string | undefined;
      if (entry.kind === "code") {
        cwd = join(deps.dataDir, "bot-code", `${slug(entry.name)}-${randomBytes(3).toString("hex")}`);
        try { writeCodeFolder(cwd, entry.files); } catch (cause) { return json(res, 400, { error: cause instanceof Error ? cause.message : String(cause) }); }
      }
      const bot = deps.store.createBot({ name: entry.name, title: entry.title, description: entry.description, soul: entry.soul, color: entry.color as BotRecord["color"], ...(cwd ? { cwd } : {}) });
      return json(res, 200, { bot: deps.wireBot(bot) });
    }
    if (!match[2] && method === "DELETE") { shelf.remove(entry.id); return json(res, 200, { ok: true }); }
    return PASS;
  };
}
