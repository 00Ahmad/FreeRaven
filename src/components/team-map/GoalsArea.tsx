import { useId } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { CARD_PART } from "@/lib/office/team-map-card";
import type { GoalLine, GoalsWork } from "@/lib/office/team-map-work";
import { chooseOffice } from "@/lib/office/view-choice";
import { useStoreDispatch } from "@/state/store-select";
import { countOf } from "../office/office-words";
import { ProgressBar, stepsDone } from "../work/RowProgress";

const AREA = "block w-full shrink-0 px-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

function GoalButton({ line, botId, openRowId }: { line: GoalLine; botId: string; openRowId: string | null }) {
  const factsId = useId();
  const open = line.rowId !== undefined && line.rowId === openRowId;
  return (
    <button type="button" data-drag-bot={botId} data-card-goal-line={line.goal.id} disabled={line.rowId === undefined} aria-expanded={open}
      aria-label={t("office.openDetails", { task: line.goal.title })} aria-describedby={factsId}
      onClick={() => chooseOffice({ taskId: open ? null : line.rowId ?? null })}
      className={cn("group/goal", AREA, open && "bg-ink/[0.06]")} style={{ height: CARD_PART.goal }}>
      <span dir="auto" title={line.goal.title} className="block truncate pt-1.5 text-[13px] font-medium leading-[18px] text-ink group-hover/goal:underline">{line.goal.title}</span>
      <span id={factsId} className="block text-[12px] leading-4 text-ink-secondary">
        <span className="flex h-[18px] min-w-0 items-center gap-2">
          <span dir="auto" title={line.step} className="min-w-0 flex-1 truncate">{line.step ?? ""}</span>
          {line.needsYou > 0 && <span data-goal-needs-you className="flex shrink-0 items-center gap-1.5 text-warning"><span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />{countOf("needsYou", line.needsYou)}</span>}
          <span className="shrink-0 tabular-nums">{stepsDone(line)}</span>
        </span>
        <span className="mt-1 block"><ProgressBar share={progressShare(line)} /></span>
      </span>
    </button>
  );
}

/** A Chief's open goals. What doesn't fit is listed on the Work page. */
export function GoalsArea({ work, botId, openRowId }: { work: GoalsWork; botId: string; openRowId: string | null }) {
  const dispatch = useStoreDispatch();
  return (
    <>
      {work.lines.map((line) => <GoalButton key={line.goal.id} line={line} botId={botId} openRowId={openRowId} />)}
      {work.more > 0 && <button type="button" data-card-more onClick={() => dispatch({ type: "showWork" })} title={t("work.title")}
        className={cn(AREA, "text-[12px] leading-4 text-ink-secondary hover:text-ink")} style={{ height: CARD_PART.more }}>{t("office.more", { count: work.more })}</button>}
    </>
  );
}
