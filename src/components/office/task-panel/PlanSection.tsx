import type { OfficePlan } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { PlanStepRow } from "../../plan-card/PlanStepRow";
import { PanelSection } from "./PanelSection";

export function PlanSection({ plan }: { plan?: OfficePlan }) {
  if (!plan || plan.total === 0) {
    return <PanelSection name="plan" title={t("office.plan")}><p className="text-[13px] leading-[18px] text-ink-secondary">{t("office.noSteps")}</p></PanelSection>;
  }
  return (
    <PanelSection name="plan" title={t("office.plan")} value={t("office.stepsLong", { done: plan.done, total: plan.total })}>
      <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-ink/10">
        <div className="h-full rounded-full bg-success" style={{ width: `${progressShare(plan) * 100}%` }} />
      </div>
      <ol>{plan.steps.map((step, index) => <PlanStepRow key={index} step={step} />)}</ol>
    </PanelSection>
  );
}
