import { useId } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { boardColumns } from "@/lib/office/work-board";
import { goalRows } from "@/lib/office/work-list";
import { useOffice } from "../office/office-context";
import { BoardColumn } from "./BoardColumn";
import { BoardHead } from "./BoardHead";
import { GoalHead } from "./GoalHead";
import { ElsewhereNote, HiddenNote } from "./WorkNotes";

export function WorkBoard({ goals, picked, singles, now }: { goals: readonly OfficeGoal[]; picked?: OfficeGoal; singles: readonly OfficeWorkRow[]; now: number }) {
  const { department } = useOffice();
  const titleId = useId();
  const hidden = goals.reduce((sum, goal) => sum + goal.hidden, 0);
  return (
    <div data-work-board className="flex flex-col gap-3.5">
      {picked ? <GoalHead goal={picked} titleId={titleId} now={now} /> : <BoardHead goals={goals} />}
      <div className="-m-px grid grid-cols-[repeat(4,minmax(214px,1fr))] gap-4 overflow-x-auto p-px pb-2">
        {boardColumns(goals, singles, department, now).map(({ id, cards }) => <BoardColumn key={id} id={id} cards={cards} now={now} showGoal={!picked} />)}
      </div>
      <ElsewhereNote count={picked ? goalRows(picked, department, now).elsewhere : 0} />
      <HiddenNote count={hidden} />
    </div>
  );
}
