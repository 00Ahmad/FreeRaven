import { BUY_STEP_COUNT } from "@/lib/cloud-buy-steps";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

export function BuySteps({ step }: { step: number | null }) {
  if (step === null) return null;
  return <div data-buy-steps={step} className="flex items-center justify-center gap-2 px-6 pb-5">
    <span aria-hidden="true" className="flex items-center gap-1.5">
      {Array.from({ length: BUY_STEP_COUNT }, (_, at) => <span key={at} className={cn("size-1.5 rounded-full", at + 1 === step ? "bg-ink" : at + 1 < step ? "bg-ink-secondary" : "bg-ink/15")} />)}
    </span>
    <span className="text-[12px] leading-4 text-ink-tertiary">{t("onboarding.tour.progress", { current: step, total: BUY_STEP_COUNT })}</span>
  </div>;
}
