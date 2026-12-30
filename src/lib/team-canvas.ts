export interface Point { x: number; y: number }
export interface View extends Point { scale: number }
export interface CardBox extends Point { width: number; height: number }
export interface Tile extends CardBox { key: string }

export const CARD_WIDTH = 236;
export const CARD_HEIGHT = 126;
export const GAP = 16;
export const TEAM_PADDING = 20;
export const HEADER_HEIGHT = 64;
export const COMPUTER_DRAG_TYPE = "application/x-fr-computer";

export function orderBots<T extends { id: string }>(bots: T[], order: string[] = []): T[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...bots].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
}

export function reorderBot(bots: { id: string }[], botId: string, insertionIndex: number): string[] {
  const ids = bots.map((bot) => bot.id);
  if (!ids.includes(botId)) return ids;
  const remaining = ids.filter((id) => id !== botId);
  remaining.splice(Math.max(0, Math.min(remaining.length, insertionIndex)), 0, botId);
  return remaining;
}

export function parseBotOrders(raw: string | null): Record<string, string[]> {
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).flatMap(([key, value]) => Array.isArray(value)
      ? [[key, [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0))]]]
      : []));
  } catch {
    return {};
  }
}

/** How tall each bot's card is: one answer shared by the layouts, the lines, dropping and the cards themselves. */
export type CardHeights = (botId: string) => number;
export const plainHeights: CardHeights = () => CARD_HEIGHT;

const SEPARATION = 24;

/** Departments moved down until none covers another, so cards that grew never hide the department placed below them.
 * `held` is the one being dragged: it stays under the pointer and moves nothing. */
export function separateTiles(tiles: readonly Tile[], held?: string): Tile[] {
  const placed: Tile[] = [];
  for (const tile of [...tiles].filter((each) => each.key !== held).sort((a, b) => a.y - b.y || a.x - b.x)) {
    let y = tile.y;
    const beside = placed.filter((other) => tile.x < other.x + other.width && other.x < tile.x + tile.width).sort((a, b) => a.y - b.y);
    for (const other of beside) if (y < other.y + other.height && other.y < y + tile.height) y = other.y + other.height + SEPARATION;
    placed.push({ ...tile, y });
  }
  const byKey = new Map(placed.map((tile) => [tile.key, tile]));
  return tiles.map((tile) => byKey.get(tile.key) ?? tile);
}

export function fitTeams(tiles: Tile[], width: number, height: number, floor = 0.3): View {
  if (!tiles.length) return { x: 0, y: 0, scale: 1 };
  const left = Math.min(...tiles.map((tile) => tile.x));
  const top = Math.min(...tiles.map((tile) => tile.y));
  const contentWidth = Math.max(...tiles.map((tile) => tile.x + tile.width)) - left;
  const contentHeight = Math.max(...tiles.map((tile) => tile.y + tile.height)) - top;
  const scale = Math.max(floor, Math.min(1, (width - 80) / contentWidth, (height - 80) / contentHeight));
  return {
    x: (width - contentWidth * scale) / 2 - left * scale,
    y: (height - contentHeight * scale) / 2 - top * scale,
    scale,
  };
}

export function zoomAt(view: View, nextScale: number, point: Point): View {
  const ratio = nextScale / view.scale;
  return {
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
    scale: nextScale,
  };
}

export function parsePositions(raw: string | null): Record<string, Point> {
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).flatMap(([key, value]) => {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return [];
      const { x, y } = value;
      return typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 100_000 &&
        typeof y === "number" && Number.isFinite(y) && Math.abs(y) < 100_000
        ? [[key, { x, y }]]
        : [];
    }));
  } catch {
    return {};
  }
}
