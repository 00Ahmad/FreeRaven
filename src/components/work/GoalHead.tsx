import type { ReactNode } from "react";

import type { OfficeGoal } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { departmentName } from "@/lib/office/work-departments";
import { goalProgress, goalTasks, isSharedGoal, leadDepartment, tasksDone } from "@/lib/office/work-list";
import { workProgress } from "@/lib/office/work-progress";
import { showWorkflowsScreen } from "@/lib/workflows";
import { useStoreDispatch } from "@/state/store-select";
import { useOffice } from "../office/office-context";
import { OpenDetails } from "./OpenDetails";
import { ProgressRing } from "./ProgressRing";
import { timeLine } from "./row-line";
import { useOpenWork } from "./use-open-work";
import { stateLabel } from "./work-words";

function LedBy({ goal }: { goal: OfficeGoal }) {
  const { summaries } = useOffice();
  if (!isSharedGoal(goal)) return null;
  const key = leadDepartment(goal);
  return <span data-led-by={key} className="ui-chip shrink-0 bg-ink/[0.05] text-ink-secondary">{t("office.ledBy", { name: departmentName(key, summaries) })}</span>;
}

function FromWorkflow({ goal }: { goal: OfficeGoal }) {
  const dispatch = useStoreDispatch();
  const workflow = goal.workflow;
  if (!workflow) return null;
  const open = () => {
    showWorkflowsScreen({ kind: "run", id: workflow.id, runId: workflow.runId });
    dispatch({ type: "showWorkflows" });
  };
  return (
    <button type="button" data-from-workflow={workflow.id} onClick={open} className="ui-chip shrink-0 bg-ink/[0.05] text-ink-secondary hover:text-ink">
      {t("workflows.fromWorkflow", { name: workflow.name })}
    </button>
  );
}

export function GoalHead({ goal, titleId, now, actions, children }: { goal: OfficeGoal; titleId: string; now: number; actions?: ReactNode; children?: ReactNode }) {
  const { taskId } = useOfficeChoice();
  const openWork = useOpenWork();
  const tasks = goalTasks(goal);
  const complete = goal.state === "done";
  const steps = complete ? undefined : workProgress(goal.state, goal.plan);
  const progress = goalProgress(goal);
  const meta = [
    t("room.responder.leadOption", { name: goal.lead.name }),
    timeLine(goal, now),
    ...(steps ? [t("office.stepsLong", { done: steps.done, total: steps.total })] : []),
    t("office.tasksDone", { ...tasksDone(tasks) }),
  ].filter(Boolean).join(" · ");
  const lead = goal.rows.find((row) => row.id === goal.id);
  const ending = lead?.state === "done" && lead.id !== tasks[0]?.id ? lead.result : undefined;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <ProgressRing done={progress.done} total={progress.total} label={complete ? stateLabel("done") : undefined} />
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id={titleId} className="relative min-w-0 text-[15px] font-semibold leading-[22px] text-ink">
            <OpenDetails id={goal.id} task={goal.title} open={taskId === goal.id} className="hover:underline" />
          </h2>
          <LedBy goal={goal} />
          <FromWorkflow goal={goal} />
        </div>
        <p data-goal-meta title={meta} className="truncate text-[12px] leading-4 tabular-nums text-ink-secondary">{meta}</p>
        {ending && <p data-goal-result dir="auto" title={ending} className="mt-1 truncate text-[12px] leading-4 text-ink-tertiary">{ending}</p>}
        {children}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <button type="button" data-open-lead aria-label={t("canvas.openBotChat", { name: goal.lead.name })} onClick={() => openWork({ botId: goal.lead.botId, threadId: goal.threadId })} className="ui-button ui-button-sm">
          {t("office.openChat")}
        </button>
      </div>
    </div>
  );
}
