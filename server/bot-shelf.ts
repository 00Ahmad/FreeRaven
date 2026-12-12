// The local Bot Library: bots the person published on this computer, kept as one JSON file each under <data>/bot-shelf.
// A chat bot is its instructions and look. A code bot also carries the files of its program folder (no secrets, no
// node_modules). Nothing leaves this computer; sharing needs a server that does not exist yet.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";

import { writeFileAtomic } from "./atomic.ts";

export type ShelfKind = "chat" | "code";
export interface ShelfFile { path: string; content: string }
export interface ShelfBot {
  id: string; kind: ShelfKind; name: string; title: string; description: string; soul: string; color: string;
  files: ShelfFile[]; publishedAt: string;
}

export const MAX_SHELF_FILES = 60;
export const MAX_SHELF_FILE_BYTES = 200_000;
export const MAX_SHELF_BYTES = 2_000_000;
const SKIPPED_FOLDERS = new Set(["node_modules", ".git", ".venv", "venv", "__pycache__", "dist", "build", ".next"]);
const SECRET_FILE = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_rsa.*|credentials.*\.json|secrets?\..*)$/i;

/** The files of a code bot's folder that are safe to publish: text, small, no secrets or dependency folders. */
export function readCodeFolder(folder: string): { files: ShelfFile[]; skipped: string[] } {
  const root = resolve(folder), files: ShelfFile[] = [], skipped: string[] = [];
  let total = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name), rel = relative(root, full).split(sep).join("/");
      if (entry.isDirectory()) { if (SKIPPED_FOLDERS.has(entry.name)) skipped.push(`${rel}/`); else walk(full); continue; }
      if (!entry.isFile()) continue;
      if (SECRET_FILE.test(entry.name)) { skipped.push(rel); continue; }
      const size = statSync(full).size;
      if (size > MAX_SHELF_FILE_BYTES || files.length >= MAX_SHELF_FILES || total + size > MAX_SHELF_BYTES) { skipped.push(rel); continue; }
      const buffer = readFileSync(full);
      if (buffer.includes(0)) { skipped.push(rel); continue; }
      total += size;
      files.push({ path: rel, content: buffer.toString("utf8") });
    }
  };
  if (existsSync(root) && statSync(root).isDirectory()) walk(root);
  return { files, skipped };
}

/** Writes a shelf bot's files into `folder`; a path that would leave it is refused. */
export function writeCodeFolder(folder: string, files: readonly ShelfFile[]): void {
  const root = resolve(folder);
  for (const file of files) {
    const target = resolve(root, file.path);
    if (target !== root && !target.startsWith(root + sep)) throw new Error(`Unsafe file path in this bot: ${file.path}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileAtomic(target, file.content);
  }
}

export function createBotShelf(dir: string) {
  const file = (id: string) => join(dir, `${id}.json`);
  const valid = (id: string) => /^[\w-]{1,64}$/.test(id);
  return {
    list(): ShelfBot[] {
      if (!existsSync(dir)) return [];
      const bots: ShelfBot[] = [];
      for (const name of readdirSync(dir)) {
        if (!name.endsWith(".json")) continue;
        try { bots.push(JSON.parse(readFileSync(join(dir, name), "utf8")) as ShelfBot); } catch { /* a damaged file is skipped */ }
      }
      return bots.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    },
    get(id: string): ShelfBot | null {
      if (!valid(id) || !existsSync(file(id))) return null;
      try { return JSON.parse(readFileSync(file(id), "utf8")) as ShelfBot; } catch { return null; }
    },
    publish(input: Omit<ShelfBot, "id" | "publishedAt">): ShelfBot {
      mkdirSync(dir, { recursive: true });
      const bot: ShelfBot = { ...input, id: randomUUID(), publishedAt: new Date().toISOString() };
      writeFileAtomic(file(bot.id), JSON.stringify(bot, null, 2));
      return bot;
    },
    remove(id: string): boolean {
      if (!valid(id) || !existsSync(file(id))) return false;
      rmSync(file(id));
      return true;
    },
  };
}
