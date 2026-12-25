import { MessageCircle, Settings, X } from "lucide-react";

import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotSettings } from "../../bot-panel/panel-link";
import { useOpenWork } from "../../work/use-open-work";
import { StatusMark } from "../StatusMark";
import { OfficeBotAvatar } from "./OfficeBotAvatar";

export function PanelHeader({ row, now, onClose }: { row: OfficeWorkRow; now: number; onClose: () => void }) {
  const dispatch = useStoreDispatch();
  const openWork = useOpenWork();
  const known = useStoreSelector((state) => state.bots.some((bot) => bot.id === row.botId));
  return (
    <header className="flex shrink-0 flex-col gap-3 px-4 pb-3 pt-4">
      <div className="flex items-center gap-3">
        <OfficeBotAvatar row={row} size={36} />
        <div className="min-w-0 flex-1">
          <h2 dir="auto" title={row.botName} className="truncate text-[17px] font-semibold leading-[22px] tracking-[-0.01em] text-ink">{row.botName}</h2>
          <StatusMark row={row} now={now} />
        </div>
        <button type="button" data-panel-close onClick={onClose} aria-label={t("office.closeDetails")} title={t("office.closeDetails")} className="ui-icon-button shrink-0 self-start">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" data-open-chat onClick={() => openWork({ botId: row.botId, threadId: row.threadId })} className="ui-button ui-button-md">
          <MessageCircle size={14} aria-hidden="true" />{t("canvas.openChat")}
        </button>
        {known && (
          <button type="button" data-open-settings onClick={() => openBotSettings(dispatch, "overview", { botId: row.botId })} className="ui-button ui-button-md">
            <Settings size={14} aria-hidden="true" />{t("botPanel.page.settings")}
          </button>
        )}
      </div>
    </header>
  );
}
