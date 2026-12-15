import type { ReactNode } from "react";
import { X } from "lucide-react";

import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { BotAvatar } from "../Avatar";
import { roundButtonCls } from "./rows";

/** The Info card's top for a bot whose settings live elsewhere: its close button, then its face, name and job. */
export function CardFace({ bot, titleId, onClose, children }: { bot: Bot; titleId: string; onClose: () => void; children?: ReactNode }) {
  const job = bot.title?.trim();
  return <>
    <div className="flex h-[50px] shrink-0 items-start justify-end px-[13px] pt-[13px]">
      <button type="button" data-panel-close onClick={onClose} aria-label={t("botSettings.simple.close")} title={t("botSettings.simple.close")} className={roundButtonCls}>
        <X size={16} aria-hidden="true" className="pointer-events-none" />
      </button>
    </div>
    <div data-panel-face="" className="flex flex-col items-center px-4 pt-3.5 text-center">
      <BotAvatar bot={bot} size={64} state="idle" motion="none" motionKey={0} animated={false} />
      <h2 id={titleId} className="mt-2 max-w-full truncate text-[17px] font-medium leading-6 text-ink">{bot.name}</h2>
      {job && <p className="mt-px max-w-full truncate text-[13px] text-ink-secondary">{job}</p>}
      {children}
    </div>
  </>;
}
