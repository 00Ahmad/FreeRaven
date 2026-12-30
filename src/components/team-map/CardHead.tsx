import type { CSSProperties, ReactNode } from "react";
import { Crown } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { BotAvatar } from "../Avatar";
import { openBotSettings } from "../bot-panel/panel-link";
import { cardStep, useCardFocus } from "./card-focus";

/** Who the card is about: opens the bot's settings, drags the card, and moves it with Alt and the arrow keys; the
 * arrow keys alone move focus to the department's next card. `large` is the card zoomed out, showing only who it is. */
export function CardHead({ bot, name, describedBy, onArrange, large = false, className, style, children }: {
  bot: Bot;
  name: string;
  describedBy?: string;
  onArrange?: (bot: Bot, delta: number) => void;
  large?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const dispatch = useStoreDispatch();
  const focus = useCardFocus();
  return (
    <button type="button" data-bot-id={bot.id} aria-label={t("canvas.editBot", { name })} aria-describedby={describedBy}
      tabIndex={focus && !focus.tabbable(bot.id) ? -1 : undefined} onFocus={() => focus?.focused(bot.id)}
      onClick={() => openBotSettings(dispatch, "identity", { botId: bot.id })}
      title={onArrange ? t("canvas.reorderHint") : undefined}
      onKeyDown={(event) => {
        const next = event.altKey || event.ctrlKey || event.metaKey ? undefined : cardStep(event.currentTarget, event.key);
        if (next) { event.preventDefault(); next.focus(); return; }
        if (!onArrange || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        event.preventDefault(); event.stopPropagation();
        onArrange(bot, event.key === "ArrowUp" ? -1 : 1);
      }}
      style={style}
      className={cn("flex min-w-0 cursor-grab items-center rounded-t-xl text-start active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent", className)}>
      <BotAvatar bot={bot} size={large ? 64 : 36} motion="none" motionKey={0} animated={false} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className={cn("truncate font-semibold", large ? "text-[28px] leading-9" : "text-[14px] leading-5")} title={name}>{name}</span>
          {bot.chiefOfStaff && <Crown size={large ? 24 : 12} className="shrink-0 text-warning" aria-label={t("chat.chiefOfStaff")} />}</span>
        {!large && <span className="block truncate text-[12px] leading-4 text-ink-secondary">{bot.title || (bot.chiefOfStaff ? t("chat.chiefOfStaff") : t("canvas.bot"))}</span>}
        {children}
      </span>
    </button>
  );
}
