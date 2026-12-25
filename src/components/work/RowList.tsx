import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { rowDepartment } from "@/lib/office/departments";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { departmentName } from "@/lib/office/work-departments";
import { leadDepartment } from "@/lib/office/work-list";
import { useOffice } from "../office/office-context";
import { usePaged } from "./use-paged";
import { ROW_COLUMNS, WIDEST_ONLY, WorkRow } from "./WorkRow";

export function RowHeadings() {
  return (
    <div aria-hidden="true" data-work-headings className={cn(ROW_COLUMNS, "mt-3.5 hidden text-[12px] font-medium leading-4 text-ink-tertiary @min-[660px]/work:grid")}>
      <span>{t("office.column.task")}</span>
      <span>{t("office.column.step")}</span>
      <span>{t("office.column.progress")}</span>
      <span className={WIDEST_ONLY}>{t("office.column.revisions")}</span>
      <span className={WIDEST_ONLY}>{t("office.column.status")}</span>
    </div>
  );
}

export function RowList({ rows, goal, now, label }: { rows: readonly OfficeWorkRow[]; goal?: OfficeGoal; now: number; label: string }) {
  const { taskId } = useOfficeChoice();
  const { department, summaries } = useOffice();
  const { shown, more } = usePaged(rows);
  const otherDepartment = (row: OfficeWorkRow) => {
    const key = rowDepartment(row);
    if (department !== null || (goal && leadDepartment(goal) === key)) return undefined;
    return summaries.length > 1 ? departmentName(key, summaries) : undefined;
  };
  return (
    <div className="flex flex-col">
      <ul aria-label={label} className="mt-1 flex flex-col gap-0.5">
        {shown.map((row) => <WorkRow key={row.id} row={row} goal={goal} now={now} open={row.id === taskId} otherDepartment={otherDepartment(row)} />)}
      </ul>
      {more}
    </div>
  );
}
