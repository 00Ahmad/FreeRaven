import type { OfficeGoal, OfficeWorkRow, WorkReview } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { isOpenRow } from "@/lib/office/status";
import { fixCount } from "@/lib/office/work-board";
import { ProgressBar } from "./RowProgress";

export const byPerson = (review: WorkReview): boolean => Boolean(review.by && "person" in review.by);

export function checksDone(review: WorkReview): { done: number; total: number } | undefined {
  const total = review.checks?.length ?? 0;
  return total ? { done: review.checks!.filter((check) => check.state !== "todo").length, total } : undefined;
}

export function sentBackLabel(review: WorkReview, count: number): string {
  if (byPerson(review)) return count === 1 ? t("office.review.sentBackYou") : t("office.review.sentBackYouMany", { count });
  return count === 1 ? t("office.review.sentBackQa") : t("office.review.sentBackQaMany", { count });
}

export const approvedLabel = (review: WorkReview): string =>
  review.by && "botId" in review.by ? t("office.review.approvedBy", { name: review.by.name }) : t("office.review.approvedByYou");

const TONE = {
  quiet: "bg-ink/[0.06] text-ink-secondary",
  accent: "bg-accent/[0.14] text-accent-text",
  success: "bg-success/[0.14] text-success",
} as const;

function Chip({ kind, tone, children }: { kind: string; tone: keyof typeof TONE; children: string }) {
  return <span data-review-chip={kind} title={children} className={cn("ui-chip self-start", TONE[tone])}><span className="truncate">{children}</span></span>;
}

/** Where a row's check stands, on its card: what QA or the person did, or is doing, with it. */
export function ReviewChip({ row, goal }: { row: OfficeWorkRow; goal?: OfficeGoal }) {
  const { review } = row;
  if (!review) return null;
  if (review.state === "sent-back") return isOpenRow(row) || row.state === "failed" ? <Chip kind="sent-back" tone="accent">{sentBackLabel(review, fixCount(row, goal))}</Chip> : null;
  if (row.state !== "done") return null;
  if (review.state === "waiting") return <Chip kind="waiting" tone="quiet">{t("office.review.waiting")}</Chip>;
  if (review.state === "approved") return <Chip kind="approved" tone="success">{approvedLabel(review)}</Chip>;
  const checks = checksDone(review);
  return (
    <>
      <Chip kind="checking" tone="accent">{checks ? t("office.review.checkingOf", checks) : t("office.review.checking")}</Chip>
      {checks && <ProgressBar share={checks.done / checks.total} tone="accent" />}
    </>
  );
}
