import type { OfficePlan, OfficeWorkRow } from "../../../shared/office-work";
import { intlLocale, t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { isOpenRow } from "@/lib/office/status";
import { workProgress, type Progress } from "@/lib/office/work-progress";

export const hasSteps = (plan: OfficePlan | undefined): plan is OfficePlan => plan !== undefined && plan.total > 0;

export const percent = (share: number): string => new Intl.NumberFormat(intlLocale(), { style: "percent", maximumFractionDigits: 0 }).format(share);

export const stepsDone = ({ done, total }: Progress): string => t("office.steps", { done, total });

export function ProgressBar({ share, tone = "success" }: { share: number; tone?: "success" | "accent" }) {
  return (
    <span aria-hidden="true" className="block h-[3px] overflow-hidden rounded-full bg-ink/10">
      <span className={tone === "accent" ? "block h-full rounded-full bg-accent" : "block h-full rounded-full bg-success"} style={{ width: `${share * 100}%` }} />
    </span>
  );
}

export function RowProgress({ row }: { row: OfficeWorkRow }) {
  const progress = workProgress(row.state, row.plan);
  if (!progress) return isOpenRow(row) ? <span className="text-[12px] leading-4 text-ink-tertiary">{t("office.noSteps")}</span> : null;
  const share = progressShare(progress);
  return (
    <span className="flex flex-col gap-1.5">
      <span className="flex justify-between gap-2 text-[12px] leading-4 tabular-nums text-ink-secondary">
        <span>{stepsDone(progress)}</span>
        <span>{percent(share)}</span>
      </span>
      <ProgressBar share={share} />
    </span>
  );
}
