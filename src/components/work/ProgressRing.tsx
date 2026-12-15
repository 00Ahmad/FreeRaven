import { intlLocale, t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";

const SIZE = 48;
const STROKE = 4;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ProgressRing({ done, total }: { done: number; total: number }) {
  const share = progressShare({ done, total });
  return (
    <span role="img" aria-label={t("cloudSetup.progress", { done, total })} title={t("cloudSetup.progress", { done, total })}
      className="relative grid size-12 shrink-0 place-items-center">
      <svg aria-hidden="true" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 -rotate-90 rtl:scale-x-[-1]">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-ink/10" />
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} strokeLinecap="round" className="stroke-success transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
          strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - share)} />
      </svg>
      <span aria-hidden="true" className="text-[12px] font-medium tabular-nums text-ink">
        {new Intl.NumberFormat(intlLocale(), { style: "percent", maximumFractionDigits: 0 }).format(share)}
      </span>
    </span>
  );
}
