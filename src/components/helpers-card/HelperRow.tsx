import { ArrowLeftRight } from "lucide-react";
import type { BotExchangeEntry } from "@/lib/bot-exchanges";
import { helperStatus, helperStatusWord, helperSubtitle, helperTask } from "@/lib/helper-rows";
import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { BotAvatar, InitialsAvatar } from "../Avatar";
import { HelperStatusChip } from "./HelperStatusChip";

export interface HelperRowActions {
  onOpen(entry: BotExchangeEntry): void;
  onAnswer(entry: BotExchangeEntry): void;
}

function Face({ bot, name }: { bot: Bot | undefined; name: string }) {
  if (bot) return <BotAvatar bot={bot} state="happy" size={24} animated={false} />;
  return <InitialsAvatar initials={name.slice(0, 1).toUpperCase()} size={24} />;
}

export function HelperRow({ entry, chatBotId, botOf, actions }: {
  entry: BotExchangeEntry;
  chatBotId: string;
  botOf: (id: string | undefined) => Bot | undefined;
  actions: HelperRowActions;
}) {
  const status = helperStatus(entry.state);
  const word = helperStatusWord(status);
  const task = helperTask(entry);
  const subtitle = helperSubtitle(entry);
  const fromLead = entry.asker.botId === chatBotId;
  const heading = [fromLead ? entry.helper.name : `${entry.asker.name} ⇄ ${entry.helper.name}`, task].filter(Boolean).join(" · ");
  const openLabel = t("chat.botExchange.open", { asker: entry.asker.name, helper: entry.helper.name });
  return (
    <li data-helper-row={entry.id} className="flex items-center gap-2.5 px-4 py-2">
      <Face bot={botOf(entry.helper.botId)} name={entry.helper.name} />
      <div className="min-w-0 flex-1">
        <p title={heading} className="flex min-w-0 items-center gap-1 text-[13px] font-medium leading-[18px] text-ink">
          {!fromLead && <>
            <span dir="auto" className="min-w-0 max-w-[40%] shrink truncate">{entry.asker.name}</span>
            <ArrowLeftRight size={14} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
          </>}
          <span dir="auto" className="min-w-0 truncate">{task ? `${entry.helper.name} · ${task}` : entry.helper.name}</span>
        </p>
        <p dir="auto" title={subtitle} data-helper-subtitle="" className="truncate text-[12px] leading-4 text-ink-secondary">{subtitle}</p>
      </div>
      <HelperStatusChip status={status}>{word}</HelperStatusChip>
      {status === "needs-you" && (
        <button type="button" data-helper-answer={entry.id} onClick={() => actions.onAnswer(entry)}
          aria-label={`${t("automations.fix.answer")} · ${entry.helper.name}`}
          className="ui-button ui-button-sm shrink-0">
          {t("automations.fix.answer")}
        </button>
      )}
      <button type="button" data-bot-exchange={entry.id} data-state={entry.state} onClick={() => actions.onOpen(entry)}
        aria-label={`${openLabel} · ${word}`} title={openLabel}
        className="ui-button ui-button-sm ui-button-ghost shrink-0">
        {t("computer.open")}
      </button>
    </li>
  );
}
