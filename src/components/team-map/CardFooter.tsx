import type { ReactNode } from "react";
import { MessageCircle, Monitor } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { CARD_PART } from "@/lib/office/team-map-card";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotSettings } from "../bot-panel/panel-link";
import { InstanceProviderMark, ProviderMark } from "../ProviderIcons";
import { iconButton } from "./icon-button";

const TOUCH_TARGET = "relative touch:after:absolute touch:after:-inset-1.5";
const ON_PICK = "opacity-0 transition-opacity motion-reduce:transition-none group-hover/card:opacity-100 group-focus-within/card:opacity-100 touch:opacity-100";

/** `quiet` keeps the buttons back until the card is under the pointer, focused or picked. */
export function CardFooter({ bot, quiet, onComputer, children }: { bot: Bot; quiet: boolean; onComputer?: (bot: Bot) => void; children?: ReactNode }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const instance = useStoreSelector((state) => state.instances.find((item) => item.instanceId === bot.modelSelection.instanceId));
  const model = instance?.models.options.find((item) => item.id === bot.modelSelection.model)?.label ?? bot.modelSelection.model;
  const reveal = quiet && ON_PICK;
  return (
    <div data-card-footer className="@container flex shrink-0 items-center gap-0.5 border-t border-hairline/30 px-1.5" style={{ height: CARD_PART.footer }}>
      <button type="button" className={cn(iconButton, "size-8", TOUCH_TARGET, reveal)} aria-label={t("canvas.openBotChat", { name: bot.name })} title={t("canvas.openChat")}
        onClick={() => openBot(dispatch, bot, showThreads)}><MessageCircle size={14} aria-hidden="true" /></button>
      {onComputer && <button type="button" className={cn(iconButton, "size-8", TOUCH_TARGET)} aria-label={t("canvas.botComputer", { name: bot.name })} title={t("computer.tab.computer")}
        onClick={() => onComputer(bot)}><Monitor size={14} aria-hidden="true" /></button>}
      {children}
      <button type="button" aria-label={t("canvas.changeModel", { name: bot.name })} title={`${t("canvas.defaultModel")}: ${model}`}
        onClick={() => openBotSettings(dispatch, "model", { botId: bot.id })}
        className={cn(TOUCH_TARGET, "ms-auto flex h-8 min-w-8 max-w-[130px] items-center gap-1.5 rounded-md px-1.5 text-[12px] leading-4 text-ink-secondary hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent", reveal)}>
        <span className="flex size-3.5 shrink-0 items-center justify-center">{instance
          ? <InstanceProviderMark instance={instance} size={13} />
          : <ProviderMark driverKind="" size={13} />}</span>
        <span className="truncate @max-xs:hidden">{model || t("canvas.defaultModel")}</span>
      </button>
    </div>
  );
}
