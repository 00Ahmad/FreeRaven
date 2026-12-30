import { useId, useMemo, useState } from "react";

import type { OfficeGoal } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { keepMatching } from "@/lib/office/office-find";
import { useOfficeFilter } from "@/lib/office/office-find-store";
import { goalRows } from "@/lib/office/work-list";
import { workPlan } from "@/lib/office/work-progress";
import { useOffice } from "../office/office-context";
import { FinishedRows } from "./FinishedRows";
import { GoalHead } from "./GoalHead";
import { PlanStepper } from "./PlanStepper";
import { RowHeadings, RowList } from "./RowList";
import { StatePill } from "./StatePill";
import { ElsewhereNote, HiddenNote } from "./WorkNotes";

export function WorkGoal({ goal, now }: { goal: OfficeGoal; now: number }) {
  const { department } = useOffice();
  const [planOpen, setPlanOpen] = useState(false);
  const titleId = useId(), planId = useId();
  const filter = useOfficeFilter(department);
  const { live, finished, finishedCounts, statuses, elsewhere } = useMemo(() => goalRows(goal, department, now, keepMatching(filter)), [goal, department, now, filter]);
  const plan = workPlan(goal.state, goal.plan);
  return (
    <section data-work-goal={goal.id} aria-labelledby={titleId} className="rounded-xl border border-hairline p-4">
      <GoalHead goal={goal} titleId={titleId} now={now} actions={plan && (
        <button type="button" data-plan-toggle aria-expanded={planOpen} aria-controls={planId} onClick={() => setPlanOpen(!planOpen)} className="ui-button ui-button-ghost ui-button-sm">
          {t(planOpen ? "office.hidePlan" : "office.showPlan")}
        </button>
      )}>
        {statuses.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{statuses.map(({ status, count }) => <StatePill key={status} status={status} count={count} />)}</div>}
      </GoalHead>
      {plan && <div id={planId} hidden={!planOpen}>{planOpen && <PlanStepper plan={plan} />}</div>}
      {live.length > 0 && <><RowHeadings /><RowList rows={live} goal={goal} now={now} label={goal.title} /></>}
      <FinishedRows rows={finished} counts={finishedCounts} goal={goal} now={now} />
      {(elsewhere > 0 || goal.hidden > 0) && <div className="mt-3 flex flex-col gap-1"><ElsewhereNote count={elsewhere} /><HiddenNote count={goal.hidden} /></div>}
    </section>
  );
}
