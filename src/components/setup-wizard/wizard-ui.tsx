import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { SetupMark } from "@/components/onboarding/setup-look";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** The one look of every wizard screen: a big calm title, a quiet line under it, generous air, one prominent pill. */
export const WIZ_TITLE = "text-[30px] font-semibold leading-[1.15] tracking-[-0.022em] text-ink [text-wrap:balance] sm:text-[34px]";
export const WIZ_SUB = "mt-3 max-w-[460px] text-[16px] leading-[1.45] text-ink-secondary [text-wrap:pretty]";
export const WIZ_CARD = "wiz-lift wiz-focus rounded-[20px] border border-hairline bg-control text-left";
const PILL = "wiz-pill wiz-focus inline-flex h-12 min-w-[168px] items-center justify-center gap-2 rounded-full bg-accent px-8 text-[16px] font-semibold text-accent-ink shadow-[0_6px_18px_-8px_var(--color-accent)] disabled:opacity-40";

export function PillButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={cn(PILL, className)}>{children}</button>;
}

/** A small quiet text link: Skip, Not now, Retry. Never competes with the pill. */
export function QuietButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...props}
      className={cn("wiz-focus rounded-md px-2 py-1 text-[14px] text-ink-tertiary transition-colors hover:text-ink disabled:opacity-40 motion-reduce:transition-none", className)}>
      {children}
    </button>
  );
}

export function BackChevron({ onClick, label = t("setupWizard.back") }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" data-wizard-back="" onClick={onClick} aria-label={label} title={label}
      className="wiz-focus flex size-9 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none">
      <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

/** Where the person is, as small dots. Not clickable: the way is Continue and Back. */
export function ProgressDots({ count, at }: { count: number; at: number }) {
  return (
    <div role="progressbar" aria-valuemin={1} aria-valuemax={count} aria-valuenow={at + 1} aria-label={t("setupWizard.progress", { current: at + 1, total: count })} className="flex items-center gap-2">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} data-dot={index === at ? "on" : index < at ? "done" : "todo"}
          className={cn("h-1.5 rounded-full transition-all duration-500 motion-reduce:transition-none", index === at ? "w-5 bg-ink" : index < at ? "w-1.5 bg-ink/45" : "w-1.5 bg-ink/15")} />
      ))}
    </div>
  );
}

/** A full-window wizard page: Back at top left, Skip at top right, the content centred, dots and the pill below. The
 * top strip stays draggable where the window has no title bar of its own. */
export function WizardFrame({ step, direction = "forward", onBack, onSkip, dots, children, footer, wide = false, mark = false }: {
  step: string; direction?: "forward" | "back"; onBack?: (() => void) | null; onSkip?: (() => void) | null;
  dots?: { count: number; at: number } | null; children: ReactNode; footer?: ReactNode; wide?: boolean; mark?: boolean;
}) {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start" }); }, [step]);
  return (
    <div ref={top} data-setup-wizard={step} className="relative flex min-h-screen w-full flex-col bg-app text-ink">
      <header className="flex h-16 shrink-0 items-center justify-between px-5">
        <div className="w-24">{onBack ? <BackChevron onClick={onBack} /> : null}</div>
        {dots ? <ProgressDots {...dots} /> : <span />}
        <div className="flex w-24 justify-end">{onSkip ? <QuietButton data-wizard-skip="" onClick={onSkip}>{t("setupWizard.skip")}</QuietButton> : null}</div>
      </header>
      <main key={step} data-dir={direction} className="wiz-in flex flex-1 flex-col items-center justify-center px-6 pb-8 pt-2 text-center">
        <div className={cn("flex w-full flex-col items-center", wide ? "max-w-[720px]" : "max-w-[520px]")}>
          {mark && <div className="mb-6 wiz-pop"><SetupMark /></div>}
          {children}
        </div>
      </main>
      {footer !== undefined && <footer className="sticky bottom-0 z-10 flex shrink-0 flex-col items-center gap-3 bg-gradient-to-t from-app from-60% to-transparent px-6 pb-9 pt-8">{footer}</footer>}
    </div>
  );
}

/** Enter presses Continue and Escape goes Back, unless the person is typing in a field that uses the key itself. */
export function useWizardKeys({ onEnter, onEscape, enabled = true }: { onEnter?: () => void; onEscape?: () => void; enabled?: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (event.key === "Enter" && onEnter) {
        // A focused button or link takes Enter for itself; only the page-level press moves on.
        if (tag === "BUTTON" || tag === "A" || tag === "TEXTAREA" || target?.dataset.keepEnter !== undefined) return;
        event.preventDefault();
        onEnter();
      } else if (event.key === "Escape" && onEscape) {
        event.preventDefault();
        onEscape();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnter, onEscape, enabled]);
}

/** A circular progress ring. `value` 0..100, or null for an unknown amount (it breathes). */
export function ProgressRing({ value, size = 132, stroke = 8, children }: { value: number | null; size?: number; stroke?: number; children?: ReactNode }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const shown = value === null ? 28 : Math.max(2, Math.min(100, value));
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? undefined} aria-label={t("setupWizard.prep.title")}>
      <svg width={size} height={size} className={cn("-rotate-90", value === null && "animate-spin motion-reduce:animate-none")} aria-hidden="true" style={value === null ? { animationDuration: "1.8s" } : undefined}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-ink/10" />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-accent)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - shown / 100)} className="wiz-ring" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}
