import { describe, expect, it } from "vitest";
import type { MapComputer } from "../../../shared/map-computer";
import { botCardBoxes } from "../team-canvas-handoffs";
import { isHub } from "../team-canvas-hub";
import { CARD_HEIGHT, separateTiles, type Tile } from "../team-canvas";
import { buildTeamMapSections } from "../team-map";
import { mapFitKey, mapGeometries, mapTiles } from "./team-map-layout";
import { mapScope } from "./team-map-scope";

const bots = [
  { id: "rex", name: "Rex", section: "Game", chiefOfStaff: true }, { id: "ana", name: "Ana", section: "Game" }, { id: "ben", name: "Ben", section: "Game" },
  { id: "cy", name: "Cy", section: "Ops" }, { id: "dee", name: "Dee" },
];
const sections = buildTeamMapSections(bots);
const plain = () => CARD_HEIGHT;
const geometriesOf = (scope: typeof sections, alone: boolean, heightOf = plain as (id: string) => number, computers: MapComputer[] = []) => mapGeometries({ sections: scope, alone, orderOf: () => [], computers, heightOf });

describe("which layout a department gets", () => {
  it("goes around its Chief only when it is shown alone, has one Chief and draws no computers", () => {
    const game = mapScope(sections, bots, "Game").sections, ops = mapScope(sections, bots, "Ops").sections;
    expect(geometriesOf(game, true).map(isHub)).toEqual([true]);
    expect(geometriesOf(sections, false).some(isHub)).toBe(false);
    expect(geometriesOf(ops, true).map(isHub)).toEqual([false]);
    expect(geometriesOf([{ ...game[0], chiefs: [bots[0], bots[1]], members: [bots[2]] }], true).map(isHub)).toEqual([false]);
    const computer: MapComputer = { id: "ana", kind: "bot", name: "Ana", botIds: ["ana"], state: "idle" };
    const [beside] = geometriesOf(game, true, plain, [computer]);
    expect(isHub(beside)).toBe(false);
    expect(beside.monitors).toHaveLength(1);
  });

  it("gives every layout the cards' own heights, and none overlap", () => {
    const heightOf = (id: string) => ({ rex: 300, ana: 240, ben: 126 })[id] ?? 186;
    const computer: MapComputer = { id: "ana", kind: "bot", name: "Ana", botIds: ["ana"], state: "idle" };
    for (const [alone, computers] of [[false, []], [true, []], [false, [computer]]] as const) {
      const [{ cards, height }] = geometriesOf(mapScope(sections, bots, "Game").sections, alone, heightOf, [...computers]);
      for (const card of cards) {
        expect(card.height).toBe(heightOf(card.botId));
        expect(card.y + card.height).toBeLessThanOrEqual(height - 20);
        for (const other of cards) if (other !== card) expect(card.x < other.x + other.width && other.x < card.x + card.width && card.y < other.y + other.height && other.y < card.y + card.height).toBe(false);
      }
    }
  });
});

describe("one department or all of them", () => {
  it("keeps only the department's bots", () => {
    expect(mapScope(sections, bots, "Game").bots.map((bot) => bot.id)).toEqual(["rex", "ana", "ben"]);
    expect(mapScope(sections, bots, "").bots.map((bot) => bot.id)).toEqual(["dee"]);
    expect(mapScope(sections, bots, null)).toEqual({ sections, bots });
  });

  it("uses the saved places for all of them and none for one", () => {
    const positions = { Game: { x: 900, y: 700 } };
    const all = mapTiles(sections, geometriesOf(sections, false), { alone: false, columns: [0, 1, 0], positions });
    expect(all.find((tile) => tile.key === "Game")).toMatchObject({ x: 900, y: 700 });
    const game = mapScope(sections, bots, "Game").sections, alone = geometriesOf(game, true);
    const tiles = mapTiles(game, alone, { alone: true, columns: [0], positions });
    expect(tiles[0]).toMatchObject({ x: 40, y: 40 });
    expect(botCardBoxes(tiles, alone).get("rex")!.width).toBe(300);
  });
});

describe("departments whose cards grew", () => {
  const tile = (key: string, x: number, y: number, height: number): Tile => ({ key, x, y, width: 200, height });
  it("move down until they are clear, and stay where they are when nothing covers them", () => {
    const tiles = [tile("low", 0, 300, 100), tile("top", 0, 0, 400), tile("side", 500, 100, 900), tile("last", 0, 450, 100)];
    expect(separateTiles(tiles).map(({ key, y }) => [key, y])).toEqual([["low", 424], ["top", 0], ["side", 100], ["last", 548]]);
    expect(separateTiles(tiles.slice(2))).toEqual(tiles.slice(2));
  });
  it("leave the one being dragged under the pointer and make no room for it", () => {
    const tiles = [tile("top", 0, 0, 400), tile("held", 0, 100, 100)];
    expect(separateTiles(tiles, "held")).toEqual(tiles);
  });
});

it("fits again for another department, bot or layout, never because a card grew", () => {
  const key = (heightOf: (id: string) => number, alone = false, scope = sections) => mapFitKey(scope, geometriesOf(scope, alone, heightOf), alone ? "Game" : null, [true]);
  const game = mapScope(sections, bots, "Game").sections;
  expect(key(() => 300)).toBe(key(plain));
  expect(key(plain, true, game)).not.toBe(key(plain));
  expect(key(plain, false, [{ ...sections[0], members: [bots[1]] }, ...sections.slice(1)])).not.toBe(key(plain));
});
