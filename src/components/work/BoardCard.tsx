import { Flag } from "lucide-react";

import type { BoardCard as Card } from "@/lib/office/work-board";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { isOpenRow, rowStatus } from "@/lib/office/status";
import { approvableHere } from "@/lib/office/work-board";
import { workProgress } from "@/lib/office/work-progress";
import { AnswerButtons } from "../office/AnswerButtons";
import { StatusMark } from "../office/StatusMark";
import { useReview } from "../office/use-review";
import { HoldingUp } from "./HoldingUp";
import { ABOVE_DETAILS, OpenDetails } from "./OpenDetails";
import { ProgressBar, stepsDone } from "./RowProgress";
import { ReviewChip } from "./ReviewChip";
import { rowLine } from "./row-line";
import { WorkAvatar } from "./WorkAvatar";

const SAID_ON_CARD = new Set(["failed", "quiet", "stopped"]);

export function BoardCard({ card: { row, goal }, now, open, showGoal, department }: { card: Card; now: number; open: boolean; showGoal: boolean; department?: string }) {
  const finished = row.state === "done" || row.state === "stopped";
  const steps = finished ? undefined : workProgress(row.state, row.plan);
  const line = finished ? undefined : rowLine(row, goal?.rows ?? [], now);
  const sentBack = row.review?.state === "sent-back" && !finished ? row.review.reason : undefined;
  return (
    <li data-board-card={row.id} data-open={open || undefined} data-stopped={row.state === "stopped" || undefined}
      className={cn("relative flex flex-col gap-1.5 rounded-xl bg-card p-3 transition-colors duration-[120ms] motion-reduce:transition-none", open ? "ring-1 ring-inset ring-accent" : "hover:bg-raised", row.state === "stopped" && "opacity-70")}>
      <div className="min-w-0">
        <OpenDetails id={row.id} task={row.task} label={t("office.openDetails", { task: row.task })} open={open} className="text-[13px] font-medium leading-[18px] text-ink" />
        {showGoal && goal && goal.title !== row.task && (
          <p data-card-goal className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-ink-tertiary">
            <Flag size={12} aria-hidden="true" className="shrink-0" /><span className="sr-only">{t("office.goal")} </span><span dir="auto" title={goal.title} className="truncate">{goal.title}</span>
          </p>
        )}
      </div>
      {sentBack && <p data-review-reason dir="auto" title={sentBack} className="line-clamp-2 break-words text-[12px] leading-4 text-ink">{t("office.review.quote", { text: sentBack })}</p>}
      {line && <p data-work-line dir="auto" title={line} className="line-clamp-2 break-words text-[12px] leading-4 text-ink-secondary">{line}</p>}
      <HoldingUp row={row} goal={goal} now={now} />
      <ReviewChip row={row} goal={goal} />
      {steps && <ProgressBar share={progressShare(steps)} />}
      <div className="flex min-w-0 items-center justify-between gap-2 text-[12px] leading-4 text-ink-secondary">
        <span className="flex min-w-0 items-center gap-1.5">
          <WorkAvatar botId={row.botId} name={row.botName} size={20} />
          <span title={row.botName} className="truncate">{department ? `${row.botName} · ${department}` : row.botName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {SAID_ON_CARD.has(rowStatus(row, now)) && <StatusMark row={row} now={now} />}
          {steps && <span className="tabular-nums"><span className="sr-only">{t("office.column.progress")} </span>{stepsDone(steps)}</span>}
        </span>
      </div>
      {isOpenRow(row) && Boolean(row.revisions) && !sentBack && <p className="text-[12px] leading-4 text-ink-tertiary">{t("office.revised", { count: row.revisions! })}</p>}
      {!open && (row.state === "needs-you" || row.state === "failed") && <div className={cn(ABOVE_DETAILS, "self-start")}><AnswerButtons row={row} goal={goal} /></div>}
      {!open && approvableHere(row) && <ApproveButton row={row} />}
    </li>
  );
}

function ApproveButton({ row }: { row: Card["row"] }) {
  const { approve, busy, error } = useReview(row);
  return (
    <div className={cn(ABOVE_DETAILS, "flex flex-col items-start gap-1")}>
      <button type="button" data-approve onClick={approve} disabled={busy} aria-label={t("office.review.approveTask", { task: row.task })} className="ui-button ui-button-sm pointer-coarse:min-h-10">
        {t("office.review.approve")}
      </button>
      {error && <p role="alert" className="text-[12px] leading-4 text-danger">{error}</p>}
    </div>
  );
}
