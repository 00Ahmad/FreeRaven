import { describe, expect, it } from "vitest";
import { HEADER_HEIGHT, TEAM_PADDING, type CardBox, type Point } from "./team-canvas";
import { dropSlot } from "./team-canvas-arrange";
import { HUB_CHIEF_WIDTH, HUB_LABEL, hubGeometry, hubPeerLines } from "./team-canvas-hub";
import type { TeamMapEdge } from "./team-map";

const members = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `m${index}` }));
const heights: Record<string, number> = { chief: 230, m0: 126, m1: 240, m2: 186, m3: 126, m5: 208, m8: 240 };
const heightOf = (id: string) => heights[id] ?? 168;
const overlaps = (a: CardBox, b: CardBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const labelBox = ({ x, y }: Point): CardBox => ({ x: x - HUB_LABEL.width / 2, y: y - HUB_LABEL.height / 2, ...HUB_LABEL });
const numbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);
const inside = (point: Point, box: CardBox) => point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height;

function curve(path: string): Point[] {
  const [sx, sy, ax, ay, bx, by, ex, ey] = numbers(path);
  return Array.from({ length: 41 }, (_, step) => {
    const t = step / 40, u = 1 - t;
    const at = (a: number, b: number, c: number, d: number) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
    return { x: at(sx, ax, bx, ex), y: at(sy, ay, by, ey) };
  });
}

/** Points along a path of straight runs and rounded corners. */
function run(path: string): Point[] {
  const flat = numbers(path);
  const corners = Array.from({ length: flat.length / 2 }, (_, index) => ({ x: flat[index * 2], y: flat[index * 2 + 1] }));
  return corners.slice(1).flatMap((to, index) => Array.from({ length: 21 }, (_, step) => ({ x: corners[index].x + (to.x - corners[index].x) * step / 20, y: corners[index].y + (to.y - corners[index].y) * step / 20 })));
}

describe.each(Array.from({ length: 13 }, (_, count) => count))("a department around its Chief, %i members", (count) => {
  const hub = hubGeometry({ id: "chief" }, members(count), heightOf);
  const [chief, ...cards] = hub.cards;

  it("overlaps no two cards and keeps them all inside the frame", () => {
    expect(chief).toMatchObject({ botId: "chief", width: HUB_CHIEF_WIDTH, height: 230 });
    expect(cards.map((card) => card.botId)).toEqual(members(count).map((bot) => bot.id));
    hub.cards.forEach((card, index) => {
      hub.cards.slice(index + 1).forEach((other) => expect(overlaps(card, other)).toBe(false));
      expect(card.height).toBe(heightOf(card.botId));
      expect(card.x).toBeGreaterThanOrEqual(TEAM_PADDING);
      expect(card.y).toBeGreaterThanOrEqual(HEADER_HEIGHT);
      expect(card.x + card.width).toBeLessThanOrEqual(hub.width - TEAM_PADDING);
      expect(card.y + card.height).toBeLessThan(hub.height);
    });
  });

  it("draws each line from the Chief's edge to the member's, clear of every card", () => {
    expect(hub.spokes).toHaveLength(count);
    hub.spokes.forEach((spoke, index) => {
      const points = curve(spoke.path), card = cards[index], left = card.x < chief.x;
      expect(points[0].x).toBe(left ? chief.x : chief.x + chief.width);
      expect(points[0].y).toBeGreaterThan(chief.y);
      expect(points[0].y).toBeLessThan(chief.y + chief.height);
      expect(points.at(-1)).toEqual({ x: left ? card.x + card.width : card.x, y: card.y + card.height / 2 });
      expect(hub.cards.filter((box) => points.some((point) => inside(point, box)))).toEqual([]);
    });
  });

  it("keeps the labels off the cards and off each other", () => {
    const labels = hub.spokes.map((spoke) => labelBox(spoke.label));
    labels.forEach((label, index) => {
      hub.cards.forEach((card) => expect(overlaps(label, card)).toBe(false));
      labels.slice(index + 1).forEach((other) => expect(overlaps(label, other)).toBe(false));
    });
  });

  it("takes lines between members around every card, each to the card's edge", () => {
    const edges: TeamMapEdge[] = members(count).flatMap((from, index) => members(count).slice(index + 1).map((to) => ({ sourceBotId: from.id, targetBotId: to.id, state: "running" as const })));
    const tile = { x: 100, y: 50 };
    const placed = hub.cards.map((card) => ({ ...card, x: card.x + tile.x, y: card.y + tile.y }));
    const taken = hub.spokes.map((spoke) => labelBox({ x: spoke.label.x + tile.x, y: spoke.label.y + tile.y }));
    const lines = hubPeerLines(edges, hub, tile);
    expect(lines).toHaveLength(edges.length);
    lines.forEach((line, index) => {
      const points = run(line.path);
      const box = placed.find((card) => card.botId === edges[index].targetBotId)!;
      expect([box.x, box.x + box.width]).toContain(points.at(-1)!.x);
      expect(points.at(-1)!.y).toBe(box.y + box.height / 2);
      expect(placed.filter((card) => points.some((point) => inside(point, card)))).toEqual([]);
      if (!line.label) return;
      const label = labelBox(line.label);
      expect([...placed, ...taken].filter((other) => overlaps(label, other))).toEqual([]);
      taken.push(label);
    });
  });
});

it("leaves lines with the Chief to the Chief's own", () => {
  const hub = hubGeometry({ id: "chief" }, members(2));
  expect(hubPeerLines([{ sourceBotId: "chief", targetBotId: "m0", state: "running" }, { sourceBotId: "m0", targetBotId: "gone", state: "running" }], hub, { x: 0, y: 0 })).toEqual([]);
});

describe("where a dropped bot lands", () => {
  const box = (x: number, y: number): CardBox => ({ x, y, width: 100, height: 50 });
  it("goes above or below the cards of one column", () => {
    const lane = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const boxes = new Map([["a", box(0, 0)], ["b", box(0, 100)], ["c", box(0, 200)]]);
    expect(dropSlot(lane, "a", boxes, { x: 10, y: 180 })).toEqual({ index: 1, anchor: { botId: "c", after: false } });
    expect(dropSlot(lane, "a", boxes, { x: 10, y: 400 })).toEqual({ index: 2, anchor: { botId: "c", after: true } });
    expect(dropSlot(lane, "c", boxes, { x: 10, y: -5 })).toEqual({ index: 0, anchor: { botId: "a", after: false } });
    expect(dropSlot([{ id: "a" }], "a", boxes, { x: 0, y: 0 })).toEqual({ index: 0 });
  });
  it("takes the side of the Chief it was dropped on", () => {
    const lane = members(4), hub = hubGeometry({ id: "chief" }, lane);
    const boxes = new Map(hub.cards.map((card) => [card.botId, card]));
    expect(dropSlot(lane, "m0", boxes, { x: hub.width - 30, y: HEADER_HEIGHT })).toEqual({ index: 1, anchor: { botId: "m1", after: false } });
    expect(dropSlot(lane, "m0", boxes, { x: hub.width - 30, y: hub.height })).toEqual({ index: 3, anchor: { botId: "m3", after: true } });
    expect(dropSlot(lane, "m3", boxes, { x: 30, y: HEADER_HEIGHT })).toEqual({ index: 0, anchor: { botId: "m0", after: false } });
  });
});
