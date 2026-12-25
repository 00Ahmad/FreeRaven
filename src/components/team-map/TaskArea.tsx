import { useId } from "react";
import { Flag, Hourglass } from "lucide-react";

import { t } from "@/lib/i18n";
import { progressShare } from "@/lib/office-work";
import { CARD_PART } from "@/lib/office/team-map-card";
import { chooseOffice } from "@/lib/office/view-choice";
import { workProgress } from "@/lib/office/work-progress";
import { AnswerButtons } from "../office/AnswerButtons";
import { countOf } from "../office/office-words";
import { ProgressBar, stepsDone } from "../work/RowProgress";
import type { CardView } from "./card-view";

/** An error from the buttons lies over the lines above them: the card has no height set aside for it. */
const ANSWERS = "relative [&_button]:block [&_button]:max-w-full [&_button]:truncate [&_[role=alert]]:absolute [&_[role=alert]]:inset-x-0 [&_[role=alert]]:bottom-full [&_[role=alert]]:line-clamp-3 [&_[role=alert]]:bg-card [&_[role=alert]]:pb-1";

export function TaskArea({ view }: { view: Extract<CardView, { kind: "task" }> }) {
  const factsId = useId();
  const { work: { row, goal, more, holding }, open, detail, goalTitle, answers } = view;
  const steps = workProgress(row.state, row.plan);
  return (
    <>
      <button type="button" data-drag-bot={row.botId} data-card-task={row.id} aria-expanded={open} aria-label={t("office.openDetails", { task: row.task })} aria-describedby={factsId}
        onClick={() => chooseOffice({ taskId: open ? null : row.id })}
        className="group/task block w-full shrink-0 px-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="flex min-w-0 items-center gap-2" style={{ height: CARD_PART.title }}>
          <span dir="auto" title={row.task} className="min-w-0 flex-1 truncate text-[13px] font-medium leading-[18px] text-ink group-hover/task:underline">{row.task}</span>
          {more > 0 && <span className="shrink-0 text-[12px] leading-4 text-ink-secondary">{t("office.more", { count: more })}</span>}
        </span>
        <span id={factsId} className="block">
          {detail && <span data-card-line dir="auto" title={detail} className="block truncate text-[12px] text-ink-secondary" style={{ height: CARD_PART.line, lineHeight: `${CARD_PART.line}px` }}>{detail}</span>}
          {goalTitle && <span data-card-goal className="flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary" style={{ height: CARD_PART.line }}>
            <Flag size={12} aria-hidden="true" className="shrink-0" /><span className="sr-only">{t("office.goal")} </span><span dir="auto" title={goalTitle} className="truncate">{goalTitle}</span>
          </span>}
          <span data-card-progress className="flex items-center gap-2.5 text-[12px] leading-4 tabular-nums text-ink-secondary" style={{ height: CARD_PART.progress }}>
            {steps ? <><span className="min-w-0 flex-1"><ProgressBar share={progressShare(steps)} /></span><span className="shrink-0">{stepsDone(steps)}</span></> : t("office.noSteps")}
          </span>
        </span>
      </button>
      {holding > 0 && <p data-card-holding className="flex shrink-0 items-center gap-1.5 px-3 text-[12px] font-medium leading-4 text-warning" style={{ height: CARD_PART.holding }}>
        <Hourglass size={13} aria-hidden="true" className="shrink-0" /><span className="truncate">{countOf("holding", holding)}</span>
      </p>}
      {answers > 0 && <div data-card-answers className="flex shrink-0 items-center px-3" style={{ height: CARD_PART.buttons * answers }}><div className={`${ANSWERS} w-full`}><AnswerButtons row={row} goal={goal} /></div></div>}
    </>
  );
}
