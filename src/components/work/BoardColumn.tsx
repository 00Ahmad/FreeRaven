import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";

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

const DOT = "size-2 shrink-0 rounded-full";

const COLUMN: Record<BoardColumnId, { title: LocaleKey; empty: LocaleKey; dot: string }> = {
  todo: { title: "office.board.todo", empty: "office.board.noTodo", dot: "border border-dashed border-ink-tertiary" },
  progress: { title: "office.board.progress", empty: "office.board.noWorking", dot: "bg-accent" },
  done: { title: "office.board.done", empty: "office.board.noFinished", dot: "border-[1.5px] border-success" },
  qa: { title: "office.board.qa", empty: "office.board.noQa", dot: "border border-accent bg-[linear-gradient(90deg,var(--color-accent)_50%,transparent_50%)] rtl:-scale-x-100" },
  approved: { title: "office.board.approved", empty: "office.board.noApproved", dot: "bg-success" },
};

const FOLDS: ReadonlySet<BoardColumnId> = new Set(["done", "approved"]);
const APPROVED_PAGE = 5;

export function BoardColumn({ id, cards, now, showGoal, hasQa }: { id: BoardColumnId; cards: readonly Card[]; now: number; showGoal: boolean; hasQa: boolean }) {
  const titleId = useId();
  const listId = useId();
  const [unfolded, setUnfolded] = useState(false);
  const { taskId } = useOfficeChoice();
  const { department, summaries } = useOffice();
  const { shown, more } = usePaged(cards, id === "approved" ? APPROVED_PAGE : undefined, id === "approved" ? "office.showMore" : "office.more");
  const { title, dot } = COLUMN[id];
  const empty = id === "qa" && !hasQa ? "office.board.noQaBot" : COLUMN[id].empty;
  const folds = FOLDS.has(id);
  const folded = folds && !unfolded;
  const named = department === null && summaries.length > 1;
  const departmentOf = ({ row }: Card) => named ? departmentName(rowDepartment(row), summaries) : undefined;
  const head = (
    <>
      <span aria-hidden="true" className={cn(DOT, dot)} />
      <span className="truncate">{t(title)}</span>
      <span data-column-count className="tabular-nums text-ink-tertiary">{cards.length}</span>
    </>
  );
  return (
    <section data-board-column={id} aria-labelledby={titleId} className="flex min-w-0 flex-col">
      <h3 id={titleId} className="flex items-center gap-2 border-b border-hairline/50 px-0.5 pb-2 text-[13px] font-medium leading-[18px] text-ink">
        {folds && (
          <button type="button" data-column-fold aria-expanded={!folded} aria-controls={listId} onClick={() => setUnfolded((open) => !open)} className="flex min-h-10 flex-1 items-center gap-2 text-start md:hidden">
            {head}
            <ChevronRight size={14} aria-hidden="true" className={cn("ms-auto shrink-0 text-ink-tertiary transition-transform duration-[120ms] motion-reduce:transition-none", folded ? "rtl:-scale-x-100" : "rotate-90")} />
          </button>
        )}
        <span className={cn("flex min-w-0 items-center gap-2", folds && "max-md:hidden")}>{head}</span>
      </h3>
      <div id={listId} data-column-body className={cn("flex flex-col", folded && "max-md:hidden")}>
        {cards.length === 0
          ? <p data-column-empty className="px-0.5 pt-3 text-[12px] leading-4 text-ink-tertiary">{t(empty)}</p>
          : <ul aria-labelledby={titleId} className="mt-2.5 flex flex-col gap-2">{shown.map((card) => <BoardCard key={card.row.id} card={card} now={now} open={card.row.id === taskId} showGoal={showGoal} department={departmentOf(card)} />)}</ul>}
        {more}
      </div>
    </section>
  );
}
