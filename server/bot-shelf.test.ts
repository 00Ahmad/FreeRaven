import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { createBotShelf, readCodeFolder, writeCodeFolder } from "./bot-shelf.ts";

const dirs: string[] = [];
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "shelf-")); dirs.push(dir); return dir; };
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe("bot shelf", () => {
  it("publishes, lists, gets and removes", () => {
    const shelf = createBotShelf(join(temp(), "shelf"));
    expect(shelf.list()).toEqual([]);
    const bot = shelf.publish({ kind: "chat", name: "Tutor", title: "", description: "d", soul: "Be kind.", color: "blue", files: [] });
    expect(shelf.list().map((b) => b.name)).toEqual(["Tutor"]);
    expect(shelf.get(bot.id)?.soul).toBe("Be kind.");
    expect(shelf.get("../x")).toBeNull();
    expect(shelf.remove(bot.id)).toBe(true);
    expect(shelf.list()).toEqual([]);
  });
  it("leaves secrets and dependency folders out of a code bot", () => {
    const dir = temp();
    mkdirSync(join(dir, "node_modules")); mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "node_modules", "a.js"), "x"); writeFileSync(join(dir, ".env"), "KEY=1");
    writeFileSync(join(dir, "src", "bot.js"), "console.log(1)"); writeFileSync(join(dir, "README.md"), "hi");
    const { files, skipped } = readCodeFolder(dir);
    expect(files.map((f) => f.path).sort()).toEqual(["README.md", "src/bot.js"]);
    expect(skipped).toEqual(expect.arrayContaining([".env", "node_modules/"]));
  });
  it("writes files back and refuses a path that escapes", () => {
    const dir = temp();
    writeCodeFolder(join(dir, "out"), [{ path: "src/a.txt", content: "hello" }]);
    expect(readFileSync(join(dir, "out", "src", "a.txt"), "utf8")).toBe("hello");
    expect(() => writeCodeFolder(join(dir, "out"), [{ path: "../evil.txt", content: "x" }])).toThrow(/Unsafe/);
  });
});
