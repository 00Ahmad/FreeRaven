import { useId } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { rowDepartment } from "@/lib/office/departments";
import { useOfficeChoice } from "@/lib/office/view-choice";
import type { BoardCard as Card, BoardColumnId } from "@/lib/office/work-board";
import { departmentName } from "@/lib/office/work-departments";
import type { LocaleKey } from "@/locales";
import { useOffice } from "../office/office-context";
import { BoardCard } from "./BoardCard";
import { usePaged } from "./use-paged";
import { STATE_DOT } from "./work-words";

const COLUMN: Record<BoardColumnId, { title: LocaleKey; empty: LocaleKey; dot: string }> = {
  attention: { title: "office.attention", empty: "office.board.noAttention", dot: STATE_DOT["needs-you"] },
  working: { title: "chat.handoff.working", empty: "office.board.noWorking", dot: STATE_DOT.working },
  waiting: { title: "task.waiting", empty: "office.board.noWaiting", dot: STATE_DOT.waiting },
  finished: { title: "office.finished", empty: "office.board.noFinished", dot: STATE_DOT.done },
};

export function BoardColumn({ id, cards, now, showGoal }: { id: BoardColumnId; cards: readonly Card[]; now: number; showGoal: boolean }) {
  const titleId = useId();
  const { taskId } = useOfficeChoice();
  const { department, summaries } = useOffice();
  const { shown, more } = usePaged(cards);
  const { title, empty, dot } = COLUMN[id];
  const named = department === null && summaries.length > 1;
  const departmentOf = ({ row }: Card) => named ? departmentName(rowDepartment(row), summaries) : undefined;
  return (
    <section data-board-column={id} aria-labelledby={titleId} className="flex min-w-0 flex-col">
      <h3 id={titleId} className="flex items-center gap-2 border-b border-hairline/50 px-0.5 pb-2 text-[13px] font-medium leading-[18px] text-ink">
        <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dot)} />
        <span className="truncate">{t(title)}</span>
        <span data-column-count className="tabular-nums text-ink-tertiary">{cards.length}</span>
      </h3>
      {cards.length === 0
        ? <p data-column-empty className="px-0.5 pt-3 text-[12px] leading-4 text-ink-tertiary">{t(empty)}</p>
        : <ul aria-labelledby={titleId} className="mt-2.5 flex flex-col gap-2">{shown.map((card) => <BoardCard key={card.row.id} card={card} now={now} open={card.row.id === taskId} showGoal={showGoal} department={departmentOf(card)} />)}</ul>}
      {more}
    </section>
  );
}
