import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

export type StepState = "done" | "now" | "later";

/** One numbered step: its number (a check once done), its title, and what to do under it. A step still to come is quiet. */
export function Step({ n, title, state = "now", children }: { n: number; title: string; state?: StepState; children?: ReactNode }) {
  return (
    <li data-step={n} data-step-state={state} className="flex gap-3">
      <span aria-hidden="true" className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium leading-none tabular-nums",
        state === "done" ? "bg-success" : state === "now" ? "bg-ink text-app" : "shadow-[inset_0_0_0_1px_var(--settings-edge)] text-ink-tertiary")}>
        {state === "done" ? <Check size={12} strokeWidth={2.5} /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className={cn("text-[13px] font-medium leading-5 [text-wrap-style:auto]!", state === "later" ? "text-ink-tertiary" : "text-ink")}>
          <span className="sr-only">{t("devicesPage.addFlow.stepOf", { n })}</span>{title}
        </span>
        {state !== "later" && children}
      </div>
    </li>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-5">{children}</ol>;
}
