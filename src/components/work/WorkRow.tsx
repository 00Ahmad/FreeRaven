import { useId } from "react";

import type { OfficeWorkRow } from "../../../shared/office-work";
import { intlLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { RAVEN_COLOR_NAMES } from "@/lib/mascot";
import { workRowAction, workRowDetail, type WorkRowAction } from "@/lib/office-work";
import { localizedRelativeTime } from "@/lib/relative-time";
import { useStoreSelector } from "@/state/store-select";
import { BotAvatar } from "../Avatar";
import { StatePill } from "./StatePill";

const ACTION_KEY: Record<WorkRowAction, LocaleKey> = { answer: "automations.fix.answer", result: "toolDetail.output", open: "sidebar.newChat.open" };

function timeLine(row: OfficeWorkRow, now: number): string | undefined {
  const locale = intlLocale();
  if (row.finishedAt !== undefined) return t("chat.goals.ended", { time: localizedRelativeTime(row.finishedAt, locale, now) });
  return row.startedAt !== undefined ? t("chat.goals.started", { time: localizedRelativeTime(row.startedAt, locale, now) }) : undefined;
}

export function WorkRow({ row, now, onOpen }: { row: OfficeWorkRow; now: number; onOpen: (row: OfficeWorkRow) => void }) {
  const taskId = useId();
  const bot = useStoreSelector((state) => state.bots.find((each) => each.id === row.botId));
  const detail = workRowDetail(row) ?? timeLine(row, now);
  const action = workRowAction(row);
  return (
    <li data-work-row={row.id} className="flex min-w-0 items-center gap-3 px-2 py-2">
      <BotAvatar bot={bot ?? { name: row.botName, color: RAVEN_COLOR_NAMES[0] }} size={32} animated={false} motion="none" motionKey={0} label="" />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-2 text-[13px] leading-[18px]">
          <span className="max-w-[40%] shrink-0 truncate font-medium text-ink" title={row.botName}>{row.botName}</span>
          <span id={taskId} dir="auto" title={row.task} className="min-w-0 truncate text-ink">{row.task}</span>
        </p>
        {detail && <p dir="auto" title={detail} className="truncate text-[12px] leading-4 text-ink-tertiary">{detail}</p>}
      </div>
      <span className="contents max-sm:hidden"><StatePill state={row.state} /></span>
      <button type="button" aria-describedby={taskId} onClick={() => onOpen(row)} className="ui-button ui-button-sm shrink-0">
        {t(ACTION_KEY[action])}
      </button>
    </li>
  );
}
