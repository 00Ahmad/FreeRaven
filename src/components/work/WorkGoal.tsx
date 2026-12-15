import { useId } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { intlLocale, t } from "@/lib/i18n";
import { goalChips, goalProgress, workSections } from "@/lib/office-work";
import { localizedRelativeTime } from "@/lib/relative-time";
import { ProgressRing } from "./ProgressRing";
import { StatePill } from "./StatePill";
import { WorkRow } from "./WorkRow";
import { stateLabel } from "./work-words";

export function WorkGoal({ goal, now, onOpen }: { goal: OfficeGoal; now: number; onOpen: (target: { botId: string; threadId: string }) => void }) {
  const titleId = useId();
  const progress = goalProgress(goal);
  const open = (row: OfficeWorkRow) => onOpen({ botId: row.botId, threadId: row.threadId });
  const meta = [t("room.responder.leadOption", { name: goal.lead.name }), t("chat.goals.started", { time: localizedRelativeTime(goal.startedAt, intlLocale(), now) })];
  return (
    <section data-work-goal={goal.id} aria-labelledby={titleId} className="rounded-xl border border-hairline p-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <ProgressRing done={progress.done} total={progress.total} />
        <div className="min-w-0 flex-1 basis-56">
          <h2 id={titleId} dir="auto" title={goal.title} className="truncate text-[15px] font-semibold leading-[22px] text-ink">{goal.title}</h2>
          <p className="truncate text-[12px] leading-4 text-ink-secondary">{meta.join(" · ")}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {goalChips(goal.counts).map(({ state, count }) => <StatePill key={state} state={state} count={count} />)}
          </div>
        </div>
        <button type="button" onClick={() => onOpen({ botId: goal.lead.botId, threadId: goal.threadId })} className="ui-button ui-button-sm shrink-0">
          {t("room.openBot", { name: goal.lead.name })}
        </button>
      </div>
      {workSections(goal.rows).map((section) => (
        <div key={section.id} data-work-section={section.id} className="mt-4">
          <h3 className="px-2 text-[12px] font-medium leading-4 text-ink-tertiary">{stateLabel(section.id)}</h3>
          <ul className="mt-1">
            {section.rows.map((row) => <WorkRow key={row.id} row={row} now={now} onOpen={open} />)}
          </ul>
        </div>
      ))}
      {goal.hidden > 0 && (
        <p data-work-hidden className="mt-3 px-2 text-[12px] leading-4 text-ink-tertiary">
          {goal.hidden === 1 ? t("work.hiddenOne") : t("work.hidden", { count: goal.hidden })}
        </p>
      )}
    </section>
  );
}
