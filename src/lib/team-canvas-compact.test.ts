import { describe, expect, it } from "vitest";
import { HEADER_HEIGHT, TEAM_PADDING, type CardBox } from "./team-canvas";
import { dropSlot } from "./team-canvas-arrange";
import { compactGeometry, memberColumns, withoutSpokes } from "./team-canvas-compact";
import { handoffLines } from "./team-canvas-handoffs";

const bots = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}` }));
const heights: Record<string, number> = { c0: 230, m0: 126, m1: 240, m2: 186, m5: 208 };
const heightOf = (id: string) => heights[id] ?? 168;
const overlaps = (a: CardBox, b: CardBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const spokePoints = (path: string) => { const [ax, ay, bx, by] = path.match(/-?\d+(\.\d+)?/g)!.map(Number); return [{ x: ax, y: ay }, { x: bx, y: by }]; };

describe.each([0, 1, 2, 5].flatMap((chiefs) => Array.from({ length: 14 }, (_, members) => [chiefs, members])))("a department among others: %i Chiefs, %i members", (chiefs, members) => {
  const geometry = compactGeometry({ chiefs: bots("c", chiefs), members: bots("m", members) }, heightOf);

  it("overlaps no two cards and keeps them all inside the frame", () => {
    expect(geometry.cards.map((card) => card.botId)).toEqual([...bots("c", chiefs), ...bots("m", members)].map((bot) => bot.id));
    expect(geometry.height).toBeGreaterThanOrEqual(210);
    for (const [index, card] of geometry.cards.entries()) {
      expect(card.height).toBe(heightOf(card.botId));
      expect(card.x >= TEAM_PADDING && card.y >= HEADER_HEIGHT && card.x + card.width <= geometry.width - TEAM_PADDING && card.y + card.height <= geometry.height - TEAM_PADDING).toBe(true);
      expect(geometry.cards.slice(index + 1).filter((other) => overlaps(card, other))).toEqual([]);
    }
  });

  it("draws its lines between the cards, never over one, each spoke ending at its member", () => {
    const lines = [...geometry.tree, ...(geometry.spokes ?? []).map((spoke) => spokePoints(spoke.path))];
    expect(lines.length > 0).toBe(chiefs > 0 && members > 0);
    expect(geometry.spokes?.map((spoke) => spoke.botId)).toEqual(chiefs === 1 && members ? bots("m", members).map((bot) => bot.id) : undefined);
    for (const [from, to] of lines) {
      const line = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
      expect(geometry.cards.filter((card) => overlaps(line, card))).toEqual([]);
    }
    for (const spoke of geometry.spokes ?? []) {
      const end = spokePoints(spoke.path)[1], card = geometry.cards.find((each) => each.botId === spoke.botId)!;
      expect([card.x, card.x + card.width, card.x + card.width / 2]).toContain(end.x);
      expect(end.y >= card.y && end.y <= card.y + card.height).toBe(true);
    }
  });
});

it("puts one Chief across the top of its members' columns", () => {
  const { cards: [chief, first, second, third] } = compactGeometry({ chiefs: bots("c", 1), members: bots("m", 4) }, heightOf);
  expect(chief).toMatchObject({ x: first.x, y: HEADER_HEIGHT, width: second.x + second.width - first.x });
  expect(first.y).toBe(second.y);
  expect(third).toMatchObject({ x: first.x, y: second.y + second.height + 28 });
  expect([0, 1, 2, 6, 7, 12, 13].map(memberColumns)).toEqual([0, 1, 2, 2, 3, 3, 4]);
});

it("leaves a Chief's hand-offs to the spokes and draws the others, a label only where it covers no card", () => {
  const geometry = compactGeometry({ chiefs: bots("c", 1), members: bots("m", 4) });
  const edges = [["c0", "m0"], ["m1", "c0"], ["m0", "m1"], ["m0", "m2"], ["m0", "else"]].map(([sourceBotId, targetBotId]) => ({ sourceBotId, targetBotId, state: "running" as const }));
  const own = withoutSpokes(edges, [geometry]);
  expect(own.map((edge) => `${edge.sourceBotId}:${edge.targetBotId}`)).toEqual(["m0:m1", "m0:m2", "m0:else"]);
  const [beside, below] = handoffLines(own, new Map(geometry.cards.map((card) => [card.botId, card])), () => true);
  expect(beside.label).toBeUndefined();
  expect(below.label).toBeDefined();
});

it("drops a bot into the column and row it is let go over", () => {
  const lane = bots("m", 4), geometry = compactGeometry({ chiefs: bots("c", 1), members: lane });
  const boxes = new Map(geometry.cards.map((card) => [card.botId, card]));
  const at = (id: string, below: number) => { const box = boxes.get(id)!; return { x: box.x + 50, y: box.y + box.height / 2 + below }; };
  expect(dropSlot(lane, "m0", boxes, at("m1", -10))).toEqual({ index: 1, anchor: { botId: "m1", after: false } });
  expect(dropSlot(lane, "m0", boxes, at("m3", 10))).toEqual({ index: 3, anchor: { botId: "m3", after: true } });
  expect(dropSlot(lane, "m3", boxes, at("m0", -10))).toEqual({ index: 0, anchor: { botId: "m0", after: false } });
});
