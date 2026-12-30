import { Check, Circle, X } from "lucide-react";

import type { OfficeGoal, OfficeWorkRow, WorkReviewCheck } from "../../../../shared/office-work";
import { formatTime } from "@/lib/clock-time";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { type HistoryEvent, reviewHistory } from "@/lib/office/review-history";
import type { LocaleKey } from "@/locales";
import { approvedLabel, checksDone } from "../../work/ReviewChip";
import { PanelSection } from "./PanelSection";

const MARK = {
  pass: { Icon: Check, tone: "text-success", label: "office.check.pass" },
  fail: { Icon: X, tone: "text-danger", label: "office.check.fail" },
  todo: { Icon: Circle, tone: "text-ink-tertiary", label: "office.check.todo" },
} as const satisfies Record<WorkReviewCheck["state"], { Icon: typeof Check; tone: string; label: LocaleKey }>;

export function ChecksSection({ row }: { row: OfficeWorkRow }) {
  const checks = row.review?.checks;
  const done = row.review && checksDone(row.review);
  if (!checks?.length || !done) return null;
  return (
    <PanelSection name="checks" title={t("office.review.checks")} value={t("office.review.checksValue", done)}>
      <ul className="flex flex-col gap-1">
        {checks.map((check, index) => {
          const { Icon, tone, label } = MARK[check.state];
          return (
            <li key={index} data-check={check.state} className="flex items-start gap-2 text-[13px] leading-[18px] text-ink">
              <Icon size={14} aria-hidden="true" className={cn("mt-0.5 shrink-0", tone)} />
              <span className="sr-only">{t(label)}: </span>
              <span dir="auto" className={cn("min-w-0 flex-1", check.state === "todo" && "text-ink-secondary")}>{check.text}</span>
            </li>
          );
        })}
      </ul>
    </PanelSection>
  );
}

function eventLine({ kind, by }: HistoryEvent): string {
  const qa = by && "botId" in by ? by.name : undefined;
  switch (kind) {
    case "done": return t("office.history.done");
    case "doneAgain": return t("office.history.doneAgain");
    case "stopped": return t("office.history.stopped");
    case "waiting": return qa ? t("office.history.handed", { name: qa }) : t("office.review.waiting");
    case "checking": return qa ? t("office.history.checking", { name: qa }) : t("office.review.checking");
    case "approved": return approvedLabel({ state: "approved", by });
    case "sentBack": return qa ? t("office.history.sentBack", { name: qa }) : t("office.history.sentBackYou");
  }
}

export function HistorySection({ row, goal }: { row: OfficeWorkRow; goal?: OfficeGoal }) {
  const events = reviewHistory(row, goal);
  if (!events.some((event) => event.kind !== "done" && event.kind !== "stopped")) return null;
  return (
    <PanelSection name="history" title={t("office.review.history")}>
      <ol className="flex flex-col gap-2 border-s border-hairline/60 ps-3">
        {events.map((event, index) => (
          <li key={index} data-history={event.kind} className="flex flex-col gap-0.5">
            <span className="flex items-baseline justify-between gap-2 text-[13px] leading-[18px] text-ink">
              <span className="min-w-0">{eventLine(event)}</span>
              {event.at !== undefined && <time dateTime={new Date(event.at).toISOString()} className="shrink-0 text-[12px] tabular-nums text-ink-tertiary">{formatTime(event.at)}</time>}
            </span>
            {event.reason && <span dir="auto" className="text-[12px] leading-4 text-ink-secondary">{t("office.review.quote", { text: event.reason })}</span>}
          </li>
        ))}
      </ol>
    </PanelSection>
  );
}
