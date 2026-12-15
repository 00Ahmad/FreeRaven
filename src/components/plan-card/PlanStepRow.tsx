import { Circle, CircleCheck, CircleDot } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { PlanStep, PlanStepState } from "@/lib/thread-plan";
import type { LocaleKey } from "@/locales";

const STATE_WORD: Record<PlanStepState, LocaleKey> = {
  done: "skillBurger.run.done",
  doing: "room.work.working",
  todo: "chat.planCard.todo",
};

function StepMark({ state }: { state: PlanStepState }) {
  if (state === "done") return <CircleCheck size={14} aria-hidden="true" className="text-success" />;
  if (state === "doing") return <CircleDot size={14} aria-hidden="true" className="text-accent" />;
  return <Circle size={14} aria-hidden="true" className="text-ink-tertiary" />;
}

export function PlanStepRow({ step }: { step: PlanStep }) {
  return (
    <li data-plan-step={step.state} aria-current={step.state === "doing" ? "step" : undefined}
      className="flex items-start gap-2.5 py-0.5">
      <span className="flex h-[18px] w-5 shrink-0 items-center justify-center"><StepMark state={step.state} /></span>
      <span dir="auto" className={cn("min-w-0 flex-1 break-words text-[13px] leading-[18px]",
        step.state === "done" && "text-ink-tertiary line-through decoration-ink-tertiary",
        step.state === "doing" && "font-medium text-ink",
        step.state === "todo" && "text-ink-secondary")}>
        <span className="sr-only">{t(STATE_WORD[step.state])}, </span>
        {step.text}
      </span>
    </li>
  );
}
