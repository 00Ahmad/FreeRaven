import { useId } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { keepMatching } from "@/lib/office/office-find";
import { useOfficeFilter } from "@/lib/office/office-find-store";
import { approvedTally, boardColumns, teamHasQa } from "@/lib/office/work-board";
import { goalRows } from "@/lib/office/work-list";
import { useOffice } from "../office/office-context";
import { BoardColumn } from "./BoardColumn";
import { BoardHead } from "./BoardHead";
import { GoalHead } from "./GoalHead";
import { ElsewhereNote, HiddenNote } from "./WorkNotes";

export function WorkBoard({ goals, picked, singles, now }: { goals: readonly OfficeGoal[]; picked?: OfficeGoal; singles: readonly OfficeWorkRow[]; now: number }) {
  const { department, sections } = useOffice();
  const titleId = useId();
  const hidden = goals.reduce((sum, goal) => sum + goal.hidden, 0);
  const filter = useOfficeFilter(department);
  const columns = boardColumns(goals, singles, department, now, keepMatching(filter));
  const hasQa = teamHasQa(sections, department);
  return (
    <div data-work-board className="flex flex-col gap-3.5">
      {picked ? <GoalHead goal={picked} titleId={titleId} now={now} /> : <BoardHead goals={goals} tally={approvedTally(columns)} />}
      <div className="-m-px grid grid-cols-1 gap-4 md:grid-cols-[repeat(5,minmax(188px,1fr))] md:overflow-x-auto p-px pb-2">
        {columns.map(({ id, cards }) => <BoardColumn key={id} id={id} cards={cards} now={now} showGoal={!picked} hasQa={hasQa} />)}
      </div>
      <ElsewhereNote count={picked ? goalRows(picked, department, now).elsewhere : 0} />
      <HiddenNote count={hidden} />
    </div>
  );
}
