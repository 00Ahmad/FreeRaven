import type { OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { buttonRows, cardHeight, type CardBody } from "@/lib/office/team-map-card";
import type { BotWork, GoalsWork, TaskWork } from "@/lib/office/team-map-work";
import { CARD_WIDTH } from "@/lib/team-canvas";
import { rowLine } from "../work/row-line";

export const CARD_PADDING = 12;

export type CardView = { height: number } & (
  | { kind: "plain" }
  | { kind: "task"; work: TaskWork; open: boolean; detail?: string; goalTitle?: string; answers: number }
  | { kind: "goals"; work: GoalsWork }
);

export const PLAIN_CARD: CardView = { kind: "plain", height: cardHeight({ kind: "plain" }) };

const INLINE_OPTIONS = 3;

function answerLabels(row: OfficeWorkRow): string[] {
  if (row.state === "failed") return [t("common.tryAgain")];
  if (row.ask?.kind === "approval") return [t("office.allow"), t("office.deny")];
  const options = row.ask?.kind === "question" ? row.ask.options : [];
  return options.length && options.length <= INLINE_OPTIONS ? options : [t("office.answerInChat")];
}

/** Everything a card shows and the height that takes, decided together. */
export function cardView(work: BotWork | undefined, openRowId: string | null, now: number): CardView {
  if (!work) return PLAIN_CARD;
  if (work.kind === "goals") return { kind: "goals", work, height: cardHeight({ kind: "goals", goals: work.lines.length, more: work.more > 0 }) };
  const { row, goal } = work;
  const open = row.id === openRowId;
  const detail = rowLine(row, goal?.rows ?? [], now);
  const goalTitle = goal && goal.title !== row.task ? goal.title : undefined;
  const answers = work.answerable && !open ? buttonRows(answerLabels(row), CARD_WIDTH - CARD_PADDING * 2 - 2) : 0;
  const body: CardBody = { kind: "task", lines: Number(Boolean(detail)) + Number(Boolean(goalTitle)), holding: work.holding > 0, buttonRows: answers };
  return { kind: "task", work, open, answers, height: cardHeight(body), ...(detail ? { detail } : {}), ...(goalTitle ? { goalTitle } : {}) };
}
