import type { CSSProperties, ReactNode } from "react";
import { Crown } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { BotAvatar } from "../Avatar";
import { openBotSettings } from "../bot-panel/panel-link";

/** Who the card is about: opens the bot's settings, drags the card, and moves it with Alt and the arrow keys. */
export function CardHead({ bot, name, describedBy, onArrange, className, style, children }: {
  bot: Bot;
  name: string;
  describedBy?: string;
  onArrange?: (bot: Bot, delta: number) => void;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const dispatch = useStoreDispatch();
  return (
    <button type="button" data-bot-id={bot.id} aria-label={t("canvas.editBot", { name })} aria-describedby={describedBy}
      onClick={() => openBotSettings(dispatch, "identity", { botId: bot.id })}
      title={onArrange ? t("canvas.reorderHint") : undefined}
      onKeyDown={(event) => {
        if (!onArrange || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        event.preventDefault(); event.stopPropagation();
        onArrange(bot, event.key === "ArrowUp" ? -1 : 1);
      }}
      style={style}
      className={cn("flex min-w-0 cursor-grab items-center rounded-t-xl text-start active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent", className)}>
      <BotAvatar bot={bot} size={36} motion="none" motionKey={0} animated={false} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className="truncate text-[14px] font-semibold leading-5" title={name}>{name}</span>
          {bot.chiefOfStaff && <Crown size={12} className="shrink-0 text-warning" aria-label={t("chat.chiefOfStaff")} />}</span>
        <span className="block truncate text-[12px] leading-4 text-ink-secondary">{bot.title || (bot.chiefOfStaff ? t("chat.chiefOfStaff") : t("canvas.bot"))}</span>
        {children}
      </span>
    </button>
  );
}
