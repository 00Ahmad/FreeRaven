import { useId } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { goalsByDepartment } from "@/lib/office/work-list";
import { useOffice } from "../office/office-context";
import { countOf } from "../office/office-words";
import { RowHeadings, RowList } from "./RowList";
import { WorkGoal } from "./WorkGoal";

const GROUP_TITLE = "text-[15px] font-semibold leading-[22px] text-ink";

function SingleTasks({ rows, now }: { rows: readonly OfficeWorkRow[]; now: number }) {
  const titleId = useId();
  if (!rows.length) return null;
  return (
    <section data-work-singles aria-labelledby={titleId} className="rounded-xl border border-hairline p-4">
      <h2 id={titleId} className={GROUP_TITLE}>{t("office.singles")}</h2>
      <RowHeadings />
      <RowList rows={rows} now={now} label={t("office.singles")} />
    </section>
  );
}

export function WorkList({ goals, singles, now }: { goals: readonly OfficeGoal[]; singles: readonly OfficeWorkRow[]; now: number }) {
  const { department, summaries } = useOffice();
  const groups = department === null ? goalsByDepartment(goals, summaries) : [];
  return (
    <>
      {groups.length > 1
        ? groups.map((group) => (
          <div key={group.key} data-work-department={group.key} className="flex flex-col gap-3.5 not-first:mt-3">
            <div className="flex items-baseline gap-2.5"><h2 className={GROUP_TITLE}>{group.name}</h2><span className="text-[12px] leading-4 text-ink-secondary">{countOf("goals", group.goals.length)}</span></div>
            {group.goals.map((goal) => <WorkGoal key={goal.id} goal={goal} now={now} />)}
          </div>
        ))
        : goals.map((goal) => <WorkGoal key={goal.id} goal={goal} now={now} />)}
      <SingleTasks rows={singles} now={now} />
    </>
  );
}
