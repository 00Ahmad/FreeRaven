import type { CardBox, Point } from "./team-canvas";

export interface DropSlot {
  /** The place in the lane the bot takes. */
  index: number;
  /** The card the drop mark is drawn beside. */
  anchor?: { botId: string; after: boolean };
}

/** Where a bot dropped at `point` lands among its lane's cards, which read left to right, then down. */
export function dropSlot(lane: ReadonlyArray<{ id: string }>, botId: string, boxes: ReadonlyMap<string, CardBox>, point: Point): DropSlot {
  const placed = lane.flatMap(({ id }) => {
    const box = boxes.get(id);
    return box ? [{ id, box, center: box.x + box.width / 2 }] : [];
  });
  const columns = [...new Set(placed.map((card) => card.center))].sort((a, b) => a - b);
  if (!columns.length) return { index: 0 };
  const nearest = columns.reduce((best, center) => (Math.abs(center - point.x) < Math.abs(best - point.x) ? center : best));
  const cards = placed.filter((card) => card.id !== botId);
  const column = cards.filter((card) => card.center === nearest);
  const below = column.findIndex(({ box }) => point.y < box.y + box.height / 2);
  const row = below < 0 ? column.length : below;
  const anchor = column[row] ?? column.at(-1);
  return {
    index: Math.min(row * columns.length + columns.indexOf(nearest), cards.length),
    ...(anchor ? { anchor: { botId: anchor.id, after: row === column.length } } : {}),
  };
}
