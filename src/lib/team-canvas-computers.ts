import { CARD_HEIGHT, CARD_WIDTH, GAP, HEADER_HEIGHT, TEAM_PADDING, plainHeights, type CardBox, type CardHeights, type Point } from "./team-canvas";
import type { Spoke } from "./team-canvas-hub";

export const MONITOR_WIDTH = 272;
export const MONITOR_HEIGHT = 208;
export const LINK_WIDTH = 44;
export const TREE_INDENT = 28;

/** What one team draws: the computers its own bots use, and the team's shared computer with the bots on Auto. */
export interface TeamComputers {
  own: ReadonlyMap<string, string>;
  team?: { id: string; botIds: readonly string[] };
}

export interface TeamGeometry {
  width: number;
  height: number;
  cards: Array<CardBox & { botId: string }>;
  monitors: Array<Point & { id: string }>;
  /** Polylines in the team's own coordinates, from a bot card's right edge to its computer's left edge. */
  links: Array<{ botId: string; computerId: string; points: Point[] }>;
  /** The chief's line down the left side to each member card, when the team has both. */
  tree: Point[][];
  /** With one Chief: each member's own line to it, coloured after the work it carries. */
  spokes?: Spoke[];
}

/**
 * With computers shown, a team is one column of rows, chiefs first, each bot's own computer beside its card and the
 * shared computer to the right of them all. Null when the team has no computer to draw: it keeps its usual layout.
 */
export function teamGeometry(section: { chiefs: ReadonlyArray<{ id: string }>; members: ReadonlyArray<{ id: string }> }, computers: TeamComputers, heightOf: CardHeights = plainHeights): TeamGeometry | null {
  const bots = [...section.chiefs, ...section.members];
  const own = bots.filter((bot) => computers.own.has(bot.id));
  if (!own.length && !computers.team) return null;
  const tree = section.chiefs.length > 0 && section.members.length > 0;
  const rows: Array<{ top: number; height: number }> = [];
  let rowsBottom = HEADER_HEIGHT - GAP;
  for (const bot of bots) {
    const row = { top: rowsBottom + GAP, height: Math.max(own.length ? MONITOR_HEIGHT : CARD_HEIGHT, heightOf(bot.id)) };
    rows.push(row);
    rowsBottom = row.top + row.height;
  }
  const rowCenter = (index: number) => rows[index].top + rows[index].height / 2;
  const cardsRight = TEAM_PADDING + (tree ? TREE_INDENT : 0) + CARD_WIDTH;
  const monitorX = cardsRight + LINK_WIDTH;
  const cards = bots.map((bot, index) => ({
    botId: bot.id,
    x: TEAM_PADDING + (tree && index >= section.chiefs.length ? TREE_INDENT : 0),
    y: rowCenter(index) - heightOf(bot.id) / 2,
    width: CARD_WIDTH,
    height: heightOf(bot.id),
  }));
  const monitors: TeamGeometry["monitors"] = [];
  const links: TeamGeometry["links"] = [];
  bots.forEach((bot, index) => {
    const id = computers.own.get(bot.id);
    if (!id) return;
    monitors.push({ id, x: monitorX, y: rowCenter(index) - MONITOR_HEIGHT / 2 });
    links.push({ botId: bot.id, computerId: id, points: [{ x: cards[index].x + CARD_WIDTH, y: rowCenter(index) }, { x: monitorX, y: rowCenter(index) }] });
  });
  let bottom = Math.max(rowsBottom, HEADER_HEIGHT + CARD_HEIGHT);
  let right = own.length ? monitorX + MONITOR_WIDTH : cardsRight;
  if (computers.team) {
    const users = bots.map((bot, index) => ({ bot, index })).filter(({ bot }) => computers.team!.botIds.includes(bot.id));
    const centers = (users.length ? users : bots.map((bot, index) => ({ bot, index }))).map(({ index }) => rowCenter(index));
    const middle = centers.length ? (Math.min(...centers) + Math.max(...centers)) / 2 : HEADER_HEIGHT + MONITOR_HEIGHT / 2;
    const x = right + LINK_WIDTH * (own.length ? 1.5 : 2);
    const y = Math.max(HEADER_HEIGHT, middle - MONITOR_HEIGHT / 2);
    const busX = x - LINK_WIDTH / 2;
    const port = y + MONITOR_HEIGHT / 2;
    monitors.push({ id: computers.team.id, x, y });
    for (const { bot, index } of users) {
      const start = { x: cards[index].x + CARD_WIDTH, y: rowCenter(index) };
      links.push({ botId: bot.id, computerId: computers.team.id, points: [start, { x: busX, y: start.y }, { x: busX, y: port }, { x, y: port }] });
    }
    right = x + MONITOR_WIDTH;
    bottom = Math.max(bottom, y + MONITOR_HEIGHT);
  }
  const treeLines: Point[][] = [];
  if (tree) {
    const spine = TEAM_PADDING + TREE_INDENT / 2;
    const firstMember = section.chiefs.length;
    treeLines.push([{ x: spine, y: cards[firstMember - 1].y + cards[firstMember - 1].height }, { x: spine, y: rowCenter(bots.length - 1) }]);
    for (let index = firstMember; index < bots.length; index++) treeLines.push([{ x: spine, y: rowCenter(index) }, { x: cards[index].x, y: rowCenter(index) }]);
  }
  return { width: right + TEAM_PADDING, height: bottom + TEAM_PADDING, cards, monitors, links, tree: treeLines };
}

export function polylinePath(points: readonly Point[]): string {
  return points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
}
