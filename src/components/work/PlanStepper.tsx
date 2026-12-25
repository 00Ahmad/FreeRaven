import type { OfficePlan, OfficePlanStep } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";

const STEP: Record<OfficePlanStep["state"], { label: LocaleKey; mark: string; text: string }> = {
  done: { label: "chat.handoff.done", mark: "border-success bg-success", text: "text-ink-tertiary" },
  doing: { label: "office.rightNow", mark: "border-accent bg-accent ring-1 ring-accent ring-offset-2 ring-offset-app", text: "font-medium text-ink" },
  todo: { label: "chat.planCard.todo", mark: "border-ink/30 bg-app", text: "text-ink-tertiary" },
};

export function PlanStepper({ plan }: { plan: OfficePlan }) {
  return (
    <ol data-plan aria-label={t("office.plan")} className="mx-1.5 mb-1 mt-4 flex flex-col gap-2.5 @min-[660px]/work:grid @min-[660px]/work:grid-cols-[repeat(auto-fit,minmax(112px,1fr))] @min-[660px]/work:gap-x-0 @min-[660px]/work:gap-y-4">
      {plan.steps.map((step, index) => {
        const { label, mark, text } = STEP[step.state];
        return (
          <li key={index} data-step={step.state} aria-current={step.state === "doing" ? "step" : undefined}
            className={cn("relative min-w-0 ps-6 text-[12px] leading-4 @min-[660px]/work:pe-3 @min-[660px]/work:ps-0 @min-[660px]/work:pt-5", text)}>
            {index < plan.steps.length - 1 && (
              <span aria-hidden="true" className={cn("absolute end-1.5 start-4.5 top-1.5 hidden h-0.5 rounded-full @min-[660px]/work:block", step.state === "done" ? "bg-success" : "bg-ink/10")} />
            )}
            <span aria-hidden="true" className={cn("absolute start-0 top-0.5 size-3 rounded-full border-2", mark)} />
            <span className="sr-only">{t(label)}: </span>
            <span dir="auto" title={step.text} className="line-clamp-2 break-words">{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
