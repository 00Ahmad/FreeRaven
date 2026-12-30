import { CARD_WIDTH, HEADER_HEIGHT, TEAM_PADDING, plainHeights, type CardBox, type CardHeights, type Point, type Tile } from "./team-canvas";
import type { TeamGeometry } from "./team-canvas-computers";
import { arrowHead, lineCounts, type HandoffLine } from "./team-canvas-handoffs";
import type { TeamMapEdge } from "./team-map";

export const HUB_CHIEF_WIDTH = 300;
/** The room between the Chief and a column of members; its lines and their labels stay inside it. */
const HUB_CHANNEL = 112;
export const HUB_LABEL = { width: 96, height: 20 };
const MEMBER_GAP = 28;
/** Room under the lowest card for the lines that pass beneath the Chief. */
const FLOOR = 32;
const PORT_STEP = 28;
const PORT_INSET = 16;
const LANE_INSET = 14;
const LANE_STEP = 5;
const LANES = 4;
const CORNER = 8;

type HubSide = 0 | 1;

export interface Spoke {
  botId: string;
  /** Ends at the member's facing edge. */
  path: string;
  /** Where the line has room for the name of its work. */
  label?: Point;
}
type HubSpoke = Spoke & { label: Point };

export interface HubGeometry extends TeamGeometry {
  chief: CardBox;
  spokes: HubSpoke[];
}

/** Members fill the two columns row by row, so their order reads left to right, then down. */
const hubSide = (index: number): HubSide => (index % 2 === 0 ? 0 : 1);

const stackHeight = (heights: readonly number[]) => heights.reduce((sum, height) => sum + height + MEMBER_GAP, -MEMBER_GAP);
const middle = (box: CardBox) => box.y + box.height / 2;

/** One department around its Chief: members left and right, each joined to the Chief by a curve in the room between. */
export function hubGeometry(chief: { id: string }, members: ReadonlyArray<{ id: string }>, heightOf: CardHeights = plainHeights): HubGeometry {
  const columns = [0, 1].map((side) => members.filter((_, index) => hubSide(index) === side));
  const heights = columns.map((column) => Math.max(0, stackHeight(column.map((bot) => heightOf(bot.id)))));
  const chiefHeight = heightOf(chief.id);
  const content = Math.max(chiefHeight, ...heights);
  const center = HEADER_HEIGHT + content / 2;
  const chiefX = TEAM_PADDING + (columns[0].length ? CARD_WIDTH + HUB_CHANNEL : 0);
  const chiefBox: CardBox = { x: chiefX, y: center - chiefHeight / 2, width: HUB_CHIEF_WIDTH, height: chiefHeight };
  const rightX = chiefX + HUB_CHIEF_WIDTH + HUB_CHANNEL;
  const placed = new Map<string, CardBox>();
  const spokes = new Map<string, HubSpoke>();
  columns.forEach((column, side) => {
    let y = center - heights[side] / 2;
    const step = column.length > 1 ? Math.min(PORT_STEP, (chiefHeight - PORT_INSET * 2) / (column.length - 1)) : 0;
    column.forEach((bot, row) => {
      const box = { x: side ? rightX : TEAM_PADDING, y, width: CARD_WIDTH, height: heightOf(bot.id) };
      const start = { x: side ? chiefX + HUB_CHIEF_WIDTH : chiefX, y: center + (row - (column.length - 1) / 2) * step };
      const end = { x: side ? rightX : TEAM_PADDING + CARD_WIDTH, y: middle(box) };
      const bend = (start.x + end.x) / 2;
      placed.set(bot.id, box);
      spokes.set(bot.id, { botId: bot.id, path: `M ${start.x} ${start.y} C ${bend} ${start.y} ${bend} ${end.y} ${end.x} ${end.y}`, label: { x: bend, y: (start.y + end.y) / 2 } });
      y += box.height + MEMBER_GAP;
    });
  });
  return {
    width: (columns[1].length ? rightX + CARD_WIDTH : chiefX + HUB_CHIEF_WIDTH) + TEAM_PADDING,
    height: HEADER_HEIGHT + content + FLOOR,
    cards: [{ botId: chief.id, ...chiefBox }, ...members.map((bot) => ({ botId: bot.id, ...placed.get(bot.id)! }))],
    monitors: [], links: [], tree: [],
    chief: chiefBox,
    spokes: members.map((bot) => spokes.get(bot.id)!),
  };
}

function roundedPath(points: readonly Point[]): string {
  const parts = [`M ${points[0].x} ${points[0].y}`];
  for (let index = 1; index < points.length - 1; index++) {
    const [before, corner, after] = [points[index - 1], points[index], points[index + 1]];
    const toward = (to: Point) => {
      const length = Math.hypot(to.x - corner.x, to.y - corner.y) || 1;
      const reach = Math.min(CORNER, length / 2) / length;
      return { x: corner.x + (to.x - corner.x) * reach, y: corner.y + (to.y - corner.y) * reach };
    };
    const into = toward(before), out = toward(after);
    parts.push(`L ${into.x} ${into.y} Q ${corner.x} ${corner.y} ${out.x} ${out.y}`);
  }
  const last = points.at(-1)!;
  return [...parts, `L ${last.x} ${last.y}`].join(" ");
}

const labelBox = ({ x, y }: Point): CardBox => ({ x: x - HUB_LABEL.width / 2, y: y - HUB_LABEL.height / 2, ...HUB_LABEL });
const overlap = (a: CardBox, b: CardBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Hand-offs between two members of a hub: through the room beside their cards and, to the other side, under the Chief.
 * A line that involves the Chief is already drawn as that member's spoke. */
export function hubPeerLines(edges: readonly TeamMapEdge[], hub: HubGeometry, tile: Point): HandoffLine[] {
  const cards = new Map(hub.cards.slice(1).map((card) => [card.botId, card]));
  const sideOf = (card: CardBox): HubSide => (card.x < hub.chief.x ? 0 : 1);
  const taken = hub.spokes.map((spoke) => labelBox(spoke.label));
  const inWorld = (point: Point): Point => ({ x: tile.x + point.x, y: tile.y + point.y });
  const peers = edges.filter((edge) => edge.sourceBotId !== edge.targetBotId && cards.has(edge.sourceBotId) && cards.has(edge.targetBotId));
  return peers.map((edge, index) => {
    const lane = LANE_INSET + (index % LANES) * LANE_STEP;
    const stop = (card: CardBox) => {
      const side = sideOf(card);
      const edgeX = side ? card.x : card.x + card.width;
      return { edge: { x: edgeX, y: middle(card) }, laneX: side ? edgeX - lane : edgeX + lane, channelX: side ? edgeX - HUB_CHANNEL / 2 : edgeX + HUB_CHANNEL / 2 };
    };
    const source = cards.get(edge.sourceBotId)!, target = cards.get(edge.targetBotId)!;
    const from = stop(source), to = stop(target);
    const across = sideOf(source) !== sideOf(target);
    const under = hub.chief.y + hub.chief.height + FLOOR / 2;
    const points = across
      ? [from.edge, { x: from.laneX, y: from.edge.y }, { x: from.laneX, y: under }, { x: to.laneX, y: under }, { x: to.laneX, y: to.edge.y }, to.edge]
      : [from.edge, { x: from.laneX, y: from.edge.y }, { x: to.laneX, y: to.edge.y }, to.edge];
    const spots = [0.5, 0.3, 0.7, 0.15, 0.85].map((share) => across
      ? { x: hub.chief.x + hub.chief.width * share, y: under }
      : { x: from.channelX, y: from.edge.y + (to.edge.y - from.edge.y) * share });
    const label = edge.state === "connected" ? undefined : spots.find((spot) => !taken.some((box) => overlap(box, labelBox(spot))));
    if (label) taken.push(labelBox(label));
    const world = points.map(inWorld);
    return {
      key: `${edge.sourceBotId}:${edge.targetBotId}`,
      state: edge.state,
      path: roundedPath(world),
      ...(edge.state === "connected" ? {} : { arrow: arrowHead(world.at(-2)!, world.at(-1)!) }),
      ...(label ? { label: inWorld(label) } : {}),
      ...lineCounts(edge),
    };
  });
}

export const isHub = (geometry: TeamGeometry): geometry is HubGeometry => "chief" in geometry;

export const hubTile = (tiles: readonly Tile[], geometries: readonly TeamGeometry[]): { hub: HubGeometry; tile: Tile } | undefined => {
  const index = geometries.findIndex(isHub);
  const hub = geometries[index];
  return hub && isHub(hub) ? { hub, tile: tiles[index] } : undefined;
};
