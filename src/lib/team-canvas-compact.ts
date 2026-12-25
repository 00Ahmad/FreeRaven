import { CARD_HEIGHT, CARD_WIDTH, HEADER_HEIGHT, TEAM_PADDING, plainHeights, type CardBox, type CardHeights, type Point } from "./team-canvas";
import type { TeamGeometry } from "./team-canvas-computers";
import { HUB_CHIEF_WIDTH, type Spoke } from "./team-canvas-hub";
import type { TeamMapEdge } from "./team-map";

export const COLUMN_GAP = 40;
/** Room for a hand-off's label between two cards of one column. */
export const ROW_GAP = 28;
const CHIEFS_A_ROW = 4;
/** Where a member's line meets its card: level with the middle of its picture. */
const TIE = 29;

interface Lanes { chiefs: ReadonlyArray<{ id: string }>; members: ReadonlyArray<{ id: string }> }
type Card = CardBox & { botId: string };

export const memberColumns = (members: number): number => (members <= 1 ? members : members <= 6 ? 2 : members <= 12 ? 3 : 4);

const spanOf = (columns: number) => Math.max(0, columns * (CARD_WIDTH + COLUMN_GAP) - COLUMN_GAP);
const bottomOf = (cards: readonly CardBox[], none: number) => Math.max(none, ...cards.map((card) => card.y + card.height));
const centerOf = (card: CardBox) => card.x + card.width / 2;

/** Cards in rows, read left to right then down, every row as tall as its tallest card. */
function grid(bots: Lanes["members"], columns: number, x: number, top: number, heightOf: CardHeights): Card[] {
  const cards: Card[] = [];
  for (let index = 0; index < bots.length; index += columns) {
    const y = index ? bottomOf(cards, top) + ROW_GAP : top;
    cards.push(...bots.slice(index, index + columns).map((bot, column) => ({
      botId: bot.id, x: x + column * (CARD_WIDTH + COLUMN_GAP), y, width: CARD_WIDTH, height: heightOf(bot.id),
    })));
  }
  return cards;
}

/** Lines from `top` down the gaps between the members' columns, and one from there to each member. */
function memberLines(cards: readonly Card[], columns: number, top: number): { trunks: Point[][]; ties: Point[][] } {
  if (columns === 1) return { trunks: [], ties: cards.map((card) => [{ x: centerOf(card), y: top }, { x: centerOf(card), y: card.y }]) };
  const ends = new Map<number, number>();
  const ties = cards.map((card, index) => {
    const column = index % columns;
    const right = column % 2 === 0 && column + 1 < columns;
    const x = right ? card.x + card.width + COLUMN_GAP / 2 : card.x - COLUMN_GAP / 2;
    const y = card.y + TIE;
    ends.set(x, Math.max(y, ends.get(x) ?? y));
    return [{ x, y }, { x: right ? card.x + card.width : card.x, y }];
  });
  return { trunks: [...ends].map(([x, y]) => [{ x, y: top }, { x, y }]), ties };
}

/** Several Chiefs meet in one line above their members. */
function sharedBar(chiefs: readonly Card[], tops: readonly number[], y: number): Point[][] {
  const lowest = chiefs.filter((card) => card.y === chiefs.at(-1)!.y);
  const reach = [...lowest.map(centerOf), ...tops];
  return [
    ...lowest.map((card) => [{ x: centerOf(card), y: card.y + card.height }, { x: centerOf(card), y }]),
    [{ x: Math.min(...reach), y }, { x: Math.max(...reach), y }],
  ];
}

/** One department among others: its Chief across the top, the members in a grid below, about as wide as it is tall. */
export function compactGeometry({ chiefs, members }: Lanes, heightOf: CardHeights = plainHeights): TeamGeometry {
  const columns = memberColumns(members.length);
  const alone = chiefs.length === 1;
  const chiefColumns = Math.min(chiefs.length, CHIEFS_A_ROW);
  const inner = Math.max(CARD_WIDTH, spanOf(columns), alone ? HUB_CHIEF_WIDTH : spanOf(chiefColumns));
  const chiefCards = alone
    ? [{ botId: chiefs[0].id, x: TEAM_PADDING, y: HEADER_HEIGHT, width: inner, height: heightOf(chiefs[0].id) }]
    : grid(chiefs, chiefColumns, TEAM_PADDING + (inner - spanOf(chiefColumns)) / 2, HEADER_HEIGHT, heightOf);
  const chiefBottom = bottomOf(chiefCards, HEADER_HEIGHT);
  const memberCards = grid(members, columns, TEAM_PADDING + (inner - spanOf(columns)) / 2, chiefs.length ? chiefBottom + ROW_GAP : HEADER_HEIGHT, heightOf);
  const cards = [...chiefCards, ...memberCards];
  const frame = { width: inner + TEAM_PADDING * 2, height: bottomOf(cards, HEADER_HEIGHT + CARD_HEIGHT) + TEAM_PADDING, cards, monitors: [], links: [] };
  if (!chiefs.length || !members.length) return { ...frame, tree: [] };
  if (alone) {
    const { trunks, ties } = memberLines(memberCards, columns, chiefBottom);
    return { ...frame, tree: trunks, spokes: ties.map(([from, to], index): Spoke => ({ botId: members[index].id, path: `M ${from.x} ${from.y} L ${to.x} ${to.y}` })) };
  }
  const bar = chiefBottom + ROW_GAP / 2;
  const { trunks, ties } = memberLines(memberCards, columns, bar);
  const tops = (trunks.length ? trunks : ties).map(([from]) => from.x);
  return { ...frame, tree: [...sharedBar(chiefCards, tops, bar), ...trunks, ...ties] };
}

/** The hand-offs that need a line of their own: one between a Chief and a member is already that member's spoke. */
export function withoutSpokes(edges: readonly TeamMapEdge[], geometries: readonly TeamGeometry[]): TeamMapEdge[] {
  const chiefOf = new Map(geometries.flatMap(({ cards, spokes = [] }) => spokes.map((spoke) => [spoke.botId, cards[0].botId] as const)));
  return edges.filter((edge) => chiefOf.get(edge.targetBotId) !== edge.sourceBotId && chiefOf.get(edge.sourceBotId) !== edge.targetBotId);
}
