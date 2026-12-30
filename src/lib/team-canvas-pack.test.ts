import { describe, expect, it } from "vitest";
import { mapColumns, mapGeometries, mapTiles } from "./office/team-map-layout";
import { cardHeight } from "./office/team-map-card";
import type { Tile, View } from "./team-canvas";
import { MIN_SCALE, SIMPLE_BELOW } from "./map-viewport";
import { fitDepartments, packColumns, placeTeams } from "./team-canvas-pack";
import type { TeamMapSection } from "./team-map";

const department = (key: string, chiefs: number, members: number): TeamMapSection => ({
  key, name: key,
  chiefs: Array.from({ length: chiefs }, (_, index) => ({ id: `${key}-chief-${index}`, name: "Chief" })),
  members: Array.from({ length: members }, (_, index) => ({ id: `${key}-${index}`, name: "Member" })),
});
const canvas = { width: 1380, height: 780 };
const COMPOSER = 96;
const working = (id: string) => (id.includes("chief") ? cardHeight({ kind: "goals", goals: 2, more: false }) : cardHeight({ kind: "task", lines: 2, holding: id.endsWith("2"), buttonRows: id.endsWith("2") ? 1 : 0 }));
const crowded = (id: string) => (id.includes("chief") ? cardHeight({ kind: "goals", goals: 4, more: true }) : cardHeight({ kind: "task", lines: 2, holding: true, buttonRows: 1 }));

function layOut(sections: TeamMapSection[], heightOf: (id: string) => number, size = canvas): Tile[] {
  const input = { sections, alone: false, orderOf: () => [], computers: [] };
  return mapTiles(sections, mapGeometries({ ...input, heightOf }), { alone: false, columns: mapColumns(input, size), positions: {} });
}
const inView = (tiles: Tile[], view: View, size: { width: number; height: number }) => tiles.every((tile) => {
  const left = tile.x * view.scale + view.x, top = tile.y * view.scale + view.y;
  return left >= 0 && top >= 0 && left + tile.width * view.scale <= size.width && top + tile.height * view.scale <= size.height;
});
const apart = (tiles: Tile[]) => tiles.every((a, index) => tiles.slice(index + 1).every((b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y));

describe("all departments at once", () => {
  const office = [department("", 0, 1), department("Game development", 1, 4), department("Marketing", 1, 3)];

  it("shows departments of 1, 5 and 4 bots whole and readable on a 1380 by 780 canvas", () => {
    for (const [heightOf, height, least] of [[working, canvas.height, 0.8], [working, canvas.height - COMPOSER, 0.7], [crowded, canvas.height, SIMPLE_BELOW]] as const) {
      const size = { width: canvas.width, height }, tiles = layOut(office, heightOf, size), view = fitDepartments(tiles, size.width, size.height);
      expect(view.scale).toBeGreaterThanOrEqual(least);
      expect(inView(tiles, view, size)).toBe(true);
      expect(apart(tiles)).toBe(true);
    }
  });

  it("shows many departments whole below the readable zoom, and starts an office too big even then at its top", () => {
    const many = Array.from({ length: 14 }, (_, index) => department(`d${index}`, 1, index % 7));
    const tiles = layOut(many, working), view = fitDepartments(tiles, canvas.width, canvas.height);
    expect(view.scale).toBeLessThan(SIMPLE_BELOW);
    expect(view.scale).toBeGreaterThan(MIN_SCALE);
    expect(apart(tiles)).toBe(true);
    expect(inView(tiles, view, canvas)).toBe(true);
    const huge = layOut(Array.from({ length: 80 }, (_, index) => department(`d${index}`, 1, 6)), working);
    const far = fitDepartments(huge, canvas.width, canvas.height);
    expect(far.scale).toBe(MIN_SCALE);
    expect(huge.every((tile) => tile.x * far.scale + far.x >= 0 && (tile.x + tile.width) * far.scale + far.x <= canvas.width)).toBe(true);
    expect(Math.min(...huge.map((tile) => tile.y)) * far.scale + far.y).toBe(40);
  });

  it("stays in the same columns while cards grow and the window changes a little", () => {
    const input = { sections: office, alone: false, orderOf: () => [], computers: [] };
    expect(mapColumns(input, { width: 1400, height: 810 })).toEqual(mapColumns(input, canvas));
    const [before, after] = [layOut(office, working), layOut(office, crowded)];
    expect(after.map((tile) => tile.x)).toEqual(before.map((tile) => tile.x));
  });
});

describe("packing", () => {
  const wide = { width: 1200, height: 900 }, tall = { width: 600, height: 1200 }, window = { width: 1600, height: 900 };

  it("takes the canvas's proportions, and two columns before the canvas is measured", () => {
    expect(packColumns([wide, wide, wide, wide], { width: 2600, height: 2000 })).toEqual([0, 1, 0, 1]);
    expect(packColumns([tall, tall, tall, tall], { width: 2600, height: 1300 })).toEqual([0, 1, 2, 3]);
    expect(packColumns([tall, tall, tall], { width: 700, height: 4000 })).toEqual([0, 0, 0]);
    expect(packColumns(Array.from({ length: 12 }, () => tall), window)).toEqual([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
    expect(packColumns([tall, tall, tall], { width: 0, height: 0 })).toEqual([0, 1, 0]);
    expect(packColumns([tall], { width: 0, height: 0 })).toEqual([0]);
    expect(packColumns([], window)).toEqual([]);
  });

  it("puts small departments under each other beside a tall one", () => {
    const small = { width: 300, height: 380 };
    expect(packColumns([tall, small, small, small], { width: 1100, height: 1300 })).toEqual([0, 1, 1, 1]);
  });

  it("places departments below the ones in their column, saved places first", () => {
    const place = (positions: Record<string, { x: number; y: number }>) => placeTeams(["A", "B", "constructor"], [tall, wide, tall], [0, 1, 0], positions).map(({ x, y }) => [x, y]);
    expect(place({})).toEqual([[40, 40], [696, 40], [40, 1296]]);
    expect(place({ B: { x: -80, y: 950 } })).toEqual([[40, 40], [-80, 950], [40, 1296]]);
    expect(placeTeams([], [], [], {})).toEqual([]);
  });
});
