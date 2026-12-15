import { useId, useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { useCardFolded } from "@/lib/card-fold";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { latestPlan, planProgress } from "@/lib/thread-plan";
import type { Message } from "@/state/store";
import { ELEVATED_FLOAT } from "../elevated";
import { PlanRing } from "./PlanRing";
import { PlanStepRow } from "./PlanStepRow";

export function PlanCard({ threadId, title, messages, busy }: { threadId: string; title?: string; messages: readonly Message[]; busy: boolean }) {
  const plan = useMemo(() => latestPlan(messages), [messages]);
  const { done, total } = plan ? planProgress(plan) : { done: 0, total: 0 };
  const finishedAndResting = total > 0 && done === total && !busy;
  const [folded, setFolded] = useCardFolded("plan", threadId, finishedAndResting);
  const listId = useId();
  if (!plan || total === 0) return null;
  const named = title?.trim();
  const heading = named ? t("chat.planCard.titled", { title: named }) : t("chat.planCard.title");
  return (
    <div data-plan-card="" className="px-4 pb-3">
      <section aria-label={heading} className={cn("chat-column overflow-hidden rounded-4xl", ELEVATED_FLOAT)}>
        <button type="button" aria-expanded={!folded} aria-controls={listId} onClick={() => setFolded(!folded)}
          className="flex min-h-10 w-full items-center gap-2.5 px-4 py-2.5 text-start transition-colors duration-120 hover:bg-ink/[0.06] active:bg-ink/[0.08] motion-reduce:transition-none">
          <PlanRing done={done} total={total} />
          <span dir="auto" title={heading} className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-[18px] text-ink">{heading}</span>
          <span data-plan-count="" className="shrink-0 text-[12px] leading-4 text-ink-secondary tabular-nums">{t("burst.progress", { done, total })}</span>
          <ChevronDown size={12} aria-hidden="true"
            className={cn("shrink-0 text-ink-tertiary transition-transform duration-150 motion-reduce:transition-none", folded && "-rotate-90 rtl:rotate-90")} />
        </button>
        <ol id={listId} hidden={folded} className="flex max-h-60 flex-col overflow-y-auto overscroll-contain px-4 pb-3">
          {plan.steps.map((step, index) => <PlanStepRow key={`${index}:${step.text}`} step={step} />)}
        </ol>
      </section>
    </div>
  );
}
