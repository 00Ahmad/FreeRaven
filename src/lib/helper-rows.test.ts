import { beforeEach, describe, expect, it } from "vitest";
import type { BotExchangeEntry } from "./bot-exchanges";
import { exchangeStatusText } from "./bot-exchange-words";
import {
  clipText, helperBotCount, helperCounts, helperCountText, helperRows, helperStatus, helperStatusWord, helperSubtitle, helpersTitle, helperTask,
} from "./helper-rows";
import { setLocale } from "./i18n";

const entry = (id: string, extra: Partial<BotExchangeEntry> = {}): BotExchangeEntry => ({
  id, asker: { botId: "atlas", name: "Atlas" }, helper: { botId: id, name: id[0]!.toUpperCase() + id.slice(1) }, threadId: `work-${id}`,
  state: "working", createdAt: 10_000, ...extra,
});

beforeEach(() => setLocale("en"));

describe("a helper's status", () => {
  it.each([
    ["needs-you", "needs-you", "Needs you"],
    ["working", "working", "Working"],
    ["asking", "waiting", "Waiting"],
    ["answered", "done", "Done"],
    ["failed", "failed", "Failed"],
    ["stopped", "stopped", "Stopped"],
    ["expired", "expired", "Expired"],
  ] as const)("%s shows as %s (%s)", (state, status, word) => {
    expect(helperStatus(state)).toBe(status);
    expect(helperStatusWord(status)).toBe(word);
  });
});

describe("the helpers card's rows", () => {
  it("puts needs you first, then working, waiting and done, then what failed or was cut short, oldest first within each", () => {
    const rows = helperRows([
      entry("scout", { state: "answered", createdAt: 1 }),
      entry("coder", { state: "asking", createdAt: 2 }),
      entry("writer", { state: "working", createdAt: 5 }),
      entry("designer", { state: "needs-you", createdAt: 4 }),
      entry("publisher", { state: "expired", createdAt: 0 }),
      entry("editor", { state: "working", createdAt: 3 }),
      entry("tester", { state: "failed", createdAt: 6 }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(["designer", "editor", "writer", "coder", "scout", "tester", "publisher"]);
  });

  it("counts each status present, in the same order", () => {
    const entries = [entry("a", { state: "answered" }), entry("b"), entry("c", { state: "needs-you" }), entry("d", { state: "needs-you" }), entry("e")];
    expect(helperCounts(entries)).toEqual([{ status: "needs-you", count: 2 }, { status: "working", count: 2 }, { status: "done", count: 1 }]);
    expect(helperCountText("needs-you", 1)).toBe("1 needs you");
    expect(helperCountText("needs-you", 2)).toBe("2 need you");
    expect(helperCountText("working", 2)).toBe("2 working");
    expect(helperCountText("waiting", 1)).toBe("1 waiting");
    expect(helperCountText("done", 3)).toBe("3 done");
    expect(helperCountText("failed", 1)).toBe("1 failed");
    expect(helperCountText("stopped", 1)).toBe("1 stopped");
    expect(helperCountText("expired", 1)).toBe("1 expired");
    expect(helperCounts([])).toEqual([]);
  });

  it("names how many bots the lead handed work to, a bot with two tasks once", () => {
    const entries = [entry("writer"), entry("writer", { id: "writer-2" }), entry("scout")];
    expect(helperBotCount(entries)).toBe(2);
    expect(helpersTitle("Atlas", entries)).toBe("Atlas handed work to 2 bots");
    expect(helpersTitle("Atlas", [entry("scout")])).toBe("Atlas handed work to 1 bot");
  });
});

describe("a helper row's words", () => {
  it("names the task by its conversation's title, and nothing when it has none", () => {
    expect(helperTask({ threadTitle: "  Draft the\nAbout page " })).toBe("Draft the About page");
    expect(helperTask({})).toBeUndefined();
    expect(helperTask({ threadTitle: "   " })).toBeUndefined();
  });

  it("asks the question while the helper needs the person", () => {
    expect(helperSubtitle(entry("designer", { state: "needs-you", question: "Is the darker blue OK?" }))).toBe("Is the darker blue OK?");
    expect(helperSubtitle(entry("designer", { state: "needs-you" }))).toBe("Designer is waiting for your answer in its conversation");
  });

  it("gives the answer, clipped, once done", () => {
    expect(helperSubtitle(entry("scout", { state: "answered", result: "Found 5 sites\n\nand 1 file" }))).toBe("Found 5 sites and 1 file");
    const long = helperSubtitle(entry("scout", { state: "answered", result: "word ".repeat(80) }));
    expect(long.length).toBeLessThanOrEqual(140);
    expect(long.endsWith("…")).toBe(true);
    expect(helperSubtitle(entry("scout", { state: "answered", finishedAt: 52_000 }))).toBe("Scout answered in 42s");
  });

  it("otherwise says how it stands, in the hand-off's own words", () => {
    expect(helperSubtitle(entry("writer"))).toBe("Writer is working on it…");
    expect(helperSubtitle(entry("coder", { state: "asking" }))).toBe("Atlas is asking Coder…");
    expect(helperSubtitle(entry("writer", { state: "stopped", finishedAt: 22_000 }))).toBe("Stopped after 12s");
    expect(helperSubtitle(entry("writer", { state: "expired", finishedAt: 70_000 }))).toBe("Ran out of time after 1m");
    expect(helperSubtitle(entry("writer", { state: "failed", result: "half done" }))).toBe("Writer couldn't finish");
    expect(exchangeStatusText(entry("writer"), 15_000)).toBe("Writer is working on it…");
  });

  it("clips long text with an ellipsis", () => {
    expect(clipText("short")).toBe("short");
    expect(clipText("abcdef ghij", 8)).toBe("abcdef…");
  });
});
