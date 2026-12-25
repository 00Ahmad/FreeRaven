import { Flag } from "lucide-react";

import type { OfficeGoal, OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { goalDepartments } from "@/lib/office/departments";
import { isLeadRow } from "@/lib/office/project-map-rows";
import { chooseOffice } from "@/lib/office/view-choice";
import { useOffice } from "../office-context";

function GoalButton({ goal, taskId }: { goal: OfficeGoal; taskId: string }) {
  const { department } = useOffice();
  const departments = goalDepartments(goal);
  const elsewhere = department !== null && !departments.includes(department);
  const pick = () => chooseOffice({ ...(elsewhere ? { department: departments[0] ?? null } : {}), goalId: goal.id, taskId });
  return (
    <button type="button" data-pick-goal={goal.id} onClick={pick} title={goal.title}
      className="-mx-1.5 mt-1 flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] leading-4 text-ink-secondary hover:bg-ink/[0.06] hover:text-ink">
      <Flag size={14} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">{t("office.goal")}: </span>
      <span dir="auto" className="truncate">{goal.title}</span>
    </button>
  );
}

export function TaskHeading({ row, goal }: { row: OfficeWorkRow; goal?: OfficeGoal }) {
  const origin = row.handedBy ? t("office.handedOverBy", { name: row.handedBy.name }) : goal && isLeadRow(row, goal) ? t("office.lead") : undefined;
  return (
    <div>
      <p dir="auto" data-panel-task className="break-words text-[15px] font-medium leading-[22px] text-ink">{row.task}</p>
      {origin && <p className="text-[12px] leading-4 text-ink-secondary">{origin}</p>}
      {goal && <GoalButton goal={goal} taskId={row.id} />}
    </div>
  );
}
