import { Check, Loader2, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { dotGlyph, dotStatusKey, stepProgress, type DotState } from "@/lib/step-dots";

export type StepDot<Id extends string> = {
  id: Id;
  label: string;
  hint?: string;
  state: DotState;
  marks?: Record<`data-${string}`, string | boolean | undefined>;
};

function Glyph({ state, index }: { state: DotState; index: number }) {
  const glyph = dotGlyph(state, index);
  if (glyph === "check") return <Check size={12} strokeWidth={3} />;
  if (glyph === "busy") return <Loader2 size={12} strokeWidth={2.5} className="animate-spin motion-reduce:animate-none" />;
  if (glyph === "skipped") return <Minus size={11} strokeWidth={3} />;
  return <>{glyph}</>;
}

export function StepDots<Id extends string>({ steps, current, onPick }: {
  steps: readonly StepDot<Id>[]; current: Id | null; onPick: (id: Id) => void;
}) {
  const progress = stepProgress(steps.map((step) => step.id), current);
  return <div className="@container/dots flex w-full flex-col items-center gap-2">
    <ol className="flex flex-wrap items-center justify-center gap-1 @md/dots:w-full @md/dots:flex-nowrap @md/dots:items-stretch @md/dots:gap-2">
      {steps.map((step, index) => {
        const here = step.id === current;
        return <li key={step.id} className="min-w-0 @md/dots:flex-1">
          <button type="button" {...step.marks} aria-current={here ? "step" : undefined} title={step.hint} onClick={() => onPick(step.id)}
            className={cn("flex min-w-0 items-center gap-2 rounded-full transition-colors duration-150 motion-reduce:transition-none @md/dots:h-full @md/dots:w-full @md/dots:flex-col @md/dots:gap-1 @md/dots:rounded-[10px] @md/dots:p-2.5",
              here ? "bg-raised py-1.5 pl-1.5 pr-3" : "p-1.5 hover:bg-raised/60")}>
            <span aria-hidden="true" className={cn("flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[12px] font-semibold tabular-nums",
              step.state === "done" ? "check-in border-success bg-success" : here ? "border-accent text-accent-text" : "border-ink-secondary/40 text-ink-secondary")}>
              <Glyph state={step.state} index={index} />
            </span>
            <span className={cn("min-w-0 truncate text-[13px] font-medium @md/dots:not-sr-only @md/dots:whitespace-normal", here ? "text-ink" : "sr-only text-ink-secondary")}>
              {step.label}{step.hint && <span className="sr-only @md/dots:not-sr-only @md/dots:block @md/dots:text-[12px] @md/dots:font-normal @md/dots:text-ink-tertiary">{step.hint}</span>}
            </span>
            <span className="sr-only"> ({t(dotStatusKey(step.state))})</span>
          </button>
        </li>;
      })}
    </ol>
    {progress && <p className="text-[12px] leading-4 text-ink-tertiary">{t("onboarding.tour.progress", progress)}</p>}
  </div>;
}
