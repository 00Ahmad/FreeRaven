import { CARD_HEIGHT } from "../team-canvas";

/** The height of every part a card is stacked from; the card draws its parts at exactly these heights. */
export const CARD_PART = {
  head: 58, title: 20, line: 18, progress: 22, holding: 22, buttons: 32, goal: 62, more: 28, end: 8, footer: 40,
} as const;
const BORDERS = 2;

export type CardBody =
  | { kind: "plain" }
  | { kind: "task"; lines: number; holding: boolean; buttonRows: number }
  | { kind: "goals"; goals: number; more: boolean };

export function cardHeight(body: CardBody): number {
  if (body.kind === "plain") return CARD_HEIGHT;
  const frame = CARD_PART.head + CARD_PART.end + CARD_PART.footer + BORDERS;
  if (body.kind === "goals") return frame + body.goals * CARD_PART.goal + (body.more ? CARD_PART.more : 0);
  return frame + CARD_PART.title + body.lines * CARD_PART.line + CARD_PART.progress
    + (body.holding ? CARD_PART.holding : 0) + body.buttonRows * CARD_PART.buttons;
}

const BUTTON_PADDING = 20;
const BUTTON_GAP = 6;
const NARROW = 7.2;
const WIDE = 13;
const isWide = (letter: string) => letter.codePointAt(0)! >= 0x2e80;

const buttonWidth = (label: string) => [...label].reduce((sum, letter) => sum + (isWide(letter) ? WIDE : NARROW), BUTTON_PADDING);

/** How many lines buttons with these words wrap onto. */
export function buttonRows(labels: readonly string[], width: number): number {
  let rows = 0, left = 0;
  for (const label of labels) {
    const needed = Math.min(width, buttonWidth(label));
    if (rows > 0 && needed + BUTTON_GAP <= left) left -= needed + BUTTON_GAP;
    else { rows += 1; left = width - needed; }
  }
  return rows;
}
