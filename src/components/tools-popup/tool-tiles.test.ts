import { describe, expect, it } from "vitest";

import { nextTileIndex, tileKey, toolTiles, toolsPopupPosition, TOOL_COLUMNS } from "./tool-tiles";

const keys = (input: Parameters<typeof toolTiles>[0]) => toolTiles(input).map(tileKey);
const BASE = ["automations", "apps", "skills", "library", "builder", "botLibrary", "vscode", "keychain", "team-map", "published-apps"];

describe("toolTiles", () => {
  it("leads with Automations and Apps, then the Tools list's rows in their order", () => {
    expect(keys({ skillBurgers: false, team: false, webPanels: [] })).toEqual(BASE);
  });

  it("adds Skill Burgers after Skills only when the feature is on", () => {
    expect(keys({ skillBurgers: true, team: false, webPanels: [] })).toEqual(["automations", "apps", "skills", "skill-burgers", ...BASE.slice(3)]);
  });

  it("adds Team files after Published apps only on a team", () => {
    expect(keys({ skillBurgers: false, team: true, webPanels: [] })).toEqual([...BASE, "team-files"]);
  });

  it("ends with a tile per pinned web panel, in their order, carrying the panel", () => {
    const panels = [{ id: "a", name: "Board" }, { id: "b", name: "Docs" }];
    const tiles = toolTiles({ skillBurgers: true, team: true, webPanels: panels });
    expect(tiles.map(tileKey).slice(-3)).toEqual(["team-files", "web-panel-a", "web-panel-b"]);
    expect(tiles.at(-1)).toEqual({ kind: "web-panel", panel: panels[1] });
  });

  it("lists every tool once", () => {
    const all = keys({ skillBurgers: true, team: true, webPanels: [] });
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(12);
  });
});

describe("nextTileIndex", () => {
  const move = (key: string, current: number, count = 10, shift = false, rtl = false) => nextTileIndex({ key, shift }, current, count, TOOL_COLUMNS, rtl);

  it("steps left and right through the tiles and wraps at the ends", () => {
    expect(move("ArrowRight", 0)).toBe(1);
    expect(move("ArrowRight", 9)).toBe(0);
    expect(move("ArrowLeft", 0)).toBe(9);
    expect(move("ArrowLeft", 5)).toBe(4);
  });

  it("reads left and right the other way in a right-to-left page", () => {
    expect(move("ArrowRight", 3, 10, false, true)).toBe(2);
    expect(move("ArrowLeft", 3, 10, false, true)).toBe(4);
  });

  it("moves down and up a column", () => {
    expect(move("ArrowDown", 1)).toBe(5);
    expect(move("ArrowUp", 5)).toBe(1);
  });

  it("goes down to the last tile when the short last row has nothing under it, and from the last row back to the top", () => {
    expect(move("ArrowDown", 6)).toBe(9);
    expect(move("ArrowDown", 9)).toBe(1);
    expect(move("ArrowDown", 8)).toBe(0);
  });

  it("goes up from the top row to the same column's lowest tile", () => {
    expect(move("ArrowUp", 0)).toBe(8);
    expect(move("ArrowUp", 1)).toBe(9);
    expect(move("ArrowUp", 3)).toBe(7);
  });

  it("jumps to the ends with Home and End", () => {
    expect(move("Home", 6)).toBe(0);
    expect(move("End", 2)).toBe(9);
  });

  it("keeps Tab and Shift+Tab inside the tiles, wrapping", () => {
    expect(move("Tab", 9)).toBe(0);
    expect(move("Tab", 3)).toBe(4);
    expect(move("Tab", 0, 10, true)).toBe(9);
  });

  it("starts from the first tile, or the last going backwards, when no tile has focus", () => {
    expect(move("ArrowRight", -1)).toBe(0);
    expect(move("ArrowDown", -1)).toBe(0);
    expect(move("ArrowUp", -1)).toBe(9);
    expect(move("Tab", -1, 10, true)).toBe(9);
  });

  it("ignores other keys and an empty grid", () => {
    expect(move("Enter", 2)).toBeNull();
    expect(move("a", 2)).toBeNull();
    expect(move("ArrowRight", -1, 0)).toBeNull();
  });
});

describe("toolsPopupPosition", () => {
  const viewport = { width: 1280, height: 800 };
  const popup = { width: 320, height: 260 };
  const row = (top: number) => ({ left: 12, right: 268, top, bottom: top + 36 });

  it("opens below its row, on the row's start edge", () => {
    expect(toolsPopupPosition(row(100), popup, viewport)).toEqual({ left: 12, top: 142, below: true });
  });

  it("opens above its row when there is no room below", () => {
    expect(toolsPopupPosition(row(700), popup, viewport)).toEqual({ left: 12, top: 434, below: false });
  });

  it("lines up with the row's right edge in a right-to-left page", () => {
    expect(toolsPopupPosition({ left: 1000, right: 1268, top: 100, bottom: 136 }, popup, viewport, true).left).toBe(948);
  });

  it("stays inside a small window", () => {
    const at = toolsPopupPosition(row(100), popup, { width: 300, height: 300 });
    expect(at.left).toBe(8);
    expect(at.top).toBeLessThanOrEqual(300 - 260);
    expect(at.top).toBeGreaterThanOrEqual(8);
  });
});
