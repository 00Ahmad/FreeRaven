import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { FinishedCounts } from "@/lib/office/work-list";
import { RowList } from "./RowList";

function finishedLine({ done, stopped, sentAgain }: FinishedCounts): string {
  return [
    ...(done ? [t("office.doneCount", { count: done })] : []),
    ...(stopped ? [t("office.stoppedCount", { count: stopped })] : []),
    ...(sentAgain ? [t("office.sentAgainCount", { count: sentAgain })] : []),
  ].join(", ");
}

export function FinishedRows({ rows, counts, goal, now }: { rows: readonly OfficeWorkRow[]; counts: FinishedCounts; goal: OfficeGoal; now: number }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (!rows.length) return null;
  return (
    <div data-work-finished className="mt-2">
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}
        className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-start text-[13px] leading-[18px] text-ink-secondary hover:bg-ink/[0.04] hover:text-ink">
        <ChevronRight size={12} aria-hidden="true" className={cn("shrink-0 transition-transform duration-[120ms] motion-reduce:transition-none", open ? "rotate-90" : "rtl:-scale-x-100")} />
        <span className="tabular-nums">{finishedLine(counts)}</span>
      </button>
      <div id={listId} hidden={!open}>{open && <RowList rows={rows} goal={goal} now={now} label={t("office.finished")} />}</div>
    </div>
  );
}
