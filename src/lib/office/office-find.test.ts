import { describe, expect, it } from "vitest";

import { botMatches, chipCounts, chipOf, goalMatches, isFiltering, mapFindResult, matchAt, NO_FILTER, rowMatches, textMatches, toggleChip, type OfficeFilter } from "./office-find";
import { goal, row } from "./office-work-fixture";
import { layoutProjectMap } from "./project-map-layout";

const qa = { botId: "qa", name: "QA" };
const filter = (query: string, ...chips: OfficeFilter["chips"]): OfficeFilter => ({ query, chips });

describe("status chips", () => {
  it("puts each current row under one chip, and a stopped row or one sent again under none", () => {
    expect(chipOf(row("a", { state: "needs-you" }))).toBe("needs-you");
    expect(chipOf(row("a", { state: "failed" }))).toBe("failed");
    expect(chipOf(row("a", { state: "working" }))).toBe("working");
    expect(chipOf(row("a", { state: "waiting" }))).toBe("working");
    expect(chipOf(row("a", { state: "done" }))).toBe("done");
    expect(chipOf(row("a", { state: "done", review: { state: "checking", by: qa } }))).toBe("qa");
    expect(chipOf(row("a", { state: "done", review: { state: "waiting", by: qa } }))).toBe("done");
    expect(chipOf(row("a", { state: "done", review: { state: "approved", by: qa } }))).toBe("approved");
    expect(chipOf(row("a", { state: "done", review: { state: "sent-back", by: qa } }))).toBe("done");
    expect(chipOf(row("a", { state: "stopped" }))).toBe("done");
    expect(chipOf(row("a", { state: "failed", replacedBy: "b" }))).toBeUndefined();
  });

  it("counts the rows of the department under each chip", () => {
    const shipped = goal("ship", "Ship it", [
      row("ship", { state: "working" }),
      row("art", { state: "failed" }),
      row("copy", { state: "done", department: "Marketing", review: { state: "approved", by: qa } }),
    ]);
    const singles = [row("ask", { state: "needs-you" })];
    expect(chipCounts([shipped], singles, null)).toEqual({ "needs-you": 1, working: 1, failed: 1, qa: 0, done: 0, approved: 1 });
    expect(chipCounts([shipped], [], "Marketing")).toEqual({ "needs-you": 0, working: 0, failed: 0, qa: 0, done: 0, approved: 1 });
  });

  it("keeps the chips in their order whichever is picked first", () => {
    expect(toggleChip(["done"], "failed")).toEqual(["failed", "done"]);
    expect(toggleChip(["failed", "done"], "failed")).toEqual(["done"]);
  });
});

describe("finding", () => {
  it("matches every word, whatever its case or accents", () => {
    expect(textMatches("", "anything")).toBe(true);
    expect(textMatches("  ")).toBe(true);
    expect(textMatches("jose level", "José", "Build Level 2")).toBe(true);
    expect(textMatches("JOSÉ", "jose")).toBe(true);
    expect(textMatches("level boss", "Build Level 2")).toBe(false);
    expect(textMatches("x", undefined)).toBe(false);
  });

  it("keeps a row when the words name its bot, its task or its goal and its chip is picked", () => {
    const failed = row("level", { botId: "builder", task: "Build level 2", state: "failed" });
    expect(rowMatches(filter("builder"), failed)).toBe(true);
    expect(rowMatches(filter("level 2"), failed)).toBe(true);
    expect(rowMatches(filter("space"), failed, { title: "Space Runner" })).toBe(true);
    expect(rowMatches(filter("space"), failed)).toBe(false);
    expect(rowMatches(filter("", "failed"), failed)).toBe(true);
    expect(rowMatches(filter("builder", "done"), failed)).toBe(false);
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(isFiltering(filter(" "))).toBe(false);
    expect(isFiltering(filter("", "done"))).toBe(true);
  });

  it("keeps a goal while one of its rows in the department matches", () => {
    const shipped = goal("ship", "Ship it", [row("ship"), row("copy", { department: "Marketing", task: "Write the post" })]);
    expect(goalMatches(filter("post"), shipped, null)).toBe(true);
    expect(goalMatches(filter("post"), shipped, "Game development")).toBe(false);
    expect(goalMatches(filter("ship it"), shipped, "Game development")).toBe(true);
  });

  it("keeps a bot whose name matches, or one of whose rows with a picked chip matches", () => {
    const rows = [{ row: row("a", { task: "Draw the hero", state: "done" }), goal: { title: "Space Runner" } }];
    expect(botMatches(filter("ada"), "Ada", rows)).toBe(true);
    expect(botMatches(filter("hero"), "Ada", rows)).toBe(true);
    expect(botMatches(filter("runner"), "Ada", rows)).toBe(true);
    expect(botMatches(filter("hero", "failed"), "Ada", rows)).toBe(false);
    expect(botMatches(filter("ada", "failed"), "Ada", rows)).toBe(false);
    expect(botMatches(filter("", "failed"), "Ada", [])).toBe(false);
    expect(botMatches(filter("ada"), "Ada", [])).toBe(true);
  });

  it("steps through the matches round in both directions", () => {
    expect(matchAt([], 3)).toBeUndefined();
    expect(matchAt(["a", "b", "c"], 0)).toBe("a");
    expect(matchAt(["a", "b", "c"], 4)).toBe("b");
    expect(matchAt(["a", "b", "c"], -1)).toBe("c");
  });
});

describe("finding on the project map", () => {
  const shipped = goal("ship", "Ship it", [row("ship", { task: "Ship it" }), row("art", { task: "Draw the box", parentId: "ship" })]);
  const quiet = goal("calm", "Tidy up", [row("calm", { task: "Tidy up" })]);
  const nodes = layoutProjectMap([{ key: "game", name: "Game", goals: [shipped, quiet], singles: [], alsoIn: {} }], { showFinished: false, showFiles: false, attention: new Set() })
    .frames.flatMap((frame) => frame.goals.flatMap((each) => each.nodes));
  const ids = (list: readonly { id: string }[]) => list.map((node) => node.id).sort();

  it("keeps a goal card lit when only one of its tasks matches, but steps only to the task", () => {
    const { kept, steps } = mapFindResult(filter("box"), nodes);
    expect(ids(kept)).toEqual(["ship:art", "ship:ship"]);
    expect(ids(steps)).toEqual(["ship:art"]);
  });

  it("steps once to a folded done card when one or more of its rows match", () => {
    const folded = goal("done", "Wrap up", [row("done", { task: "Wrap up" }), row("one", { task: "Paint the lighthouse", parentId: "done", state: "done" }), row("two", { task: "Light the lighthouse", parentId: "done", state: "done" })]);
    const map = layoutProjectMap([{ key: "game", name: "Game", goals: [folded], singles: [], alsoIn: {} }], { showFinished: false, showFiles: false, attention: new Set() })
      .frames.flatMap((frame) => frame.goals.flatMap((each) => each.nodes));
    const { kept, steps } = mapFindResult(filter("lighthouse"), map);
    expect(steps.map((node) => node.kind)).toEqual(["finished"]);
    expect(ids(kept)).toEqual(ids([...steps, map.find((node) => node.kind === "goal")!]));
  });

  it("dims a goal when neither it nor its tasks match", () => {
    expect(ids(mapFindResult(filter("tidy"), nodes).kept)).toEqual(["calm:calm"]);
    expect(mapFindResult(filter("nothing like it"), nodes).kept).toEqual([]);
  });
});
