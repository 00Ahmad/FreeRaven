import { use, useId, useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { exchangeEnded, type BotExchangeEntry } from "@/lib/bot-exchanges";
import { useCardFolded } from "@/lib/card-fold";
import { cn } from "@/lib/cn";
import { helperCounts, helperCountText, helperRows, helpersTitle } from "@/lib/helper-rows";
import { useShowThreads } from "@/lib/thread-preferences";
import { BotExchangesContext } from "@/lib/use-bot-exchanges";
import { openThread, type Bot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { useStoreSelector } from "@/state/store-select";
import { ELEVATED_FLOAT } from "../elevated";
import { OpenExchangeContext } from "../HandoffExchange";
import { HelperRow, type HelperRowActions } from "./HelperRow";
import { HelperStatusChip } from "./HelperStatusChip";

export function HelpersCard({ lead }: { lead: Pick<Bot, "id" | "name" | "threadId"> }) {
  const { exchanges } = use(BotExchangesContext);
  const open = use(OpenExchangeContext);
  const bots = useStoreSelector((state) => state.bots);
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const [folded, setFolded] = useCardFolded("helpers", lead.threadId);
  const bodyId = useId();
  const rows = useMemo(() => helperRows(exchanges), [exchanges]);
  const anyOpen = exchanges.some((entry) => !exchangeEnded(entry.state));
  if (!open || !anyOpen) return null;
  const botOf = (id: string | undefined) => id ? bots.find((candidate) => candidate.id === id) : undefined;
  const actions: HelperRowActions = {
    onOpen: (entry: BotExchangeEntry) => open({
      id: entry.id, threadId: entry.threadId,
      asker: { botId: entry.asker.botId ?? "", name: entry.asker.name, color: botOf(entry.asker.botId)?.color },
      helper: { botId: entry.helper.botId, name: entry.helper.name, color: botOf(entry.helper.botId)?.color },
    }),
    onAnswer: (entry: BotExchangeEntry) => openThread(store.dispatch, { botId: entry.helper.botId, threadId: entry.threadId }, store.state(), showThreads),
  };
  const title = helpersTitle(lead.name, exchanges);
  return (
    <div role="status" data-bot-exchange-line="" className="pointer-events-none px-4 pb-2">
      <section aria-label={title} className={cn("pointer-events-auto overflow-hidden rounded-4xl", ELEVATED_FLOAT)}>
        <button type="button" aria-expanded={!folded} aria-controls={bodyId} onClick={() => setFolded(!folded)}
          className="flex min-h-10 w-full items-center gap-2 px-4 py-2 text-start transition-colors duration-120 hover:bg-ink/[0.06] active:bg-ink/[0.08] motion-reduce:transition-none">
          <span dir="auto" title={title} className="min-w-0 truncate text-[13px] font-semibold leading-[18px] text-ink">{title}</span>
          <span data-helper-counts="" className="flex h-5.5 min-w-0 flex-1 flex-wrap items-center justify-end gap-1 overflow-hidden">
            {helperCounts(exchanges).map(({ status, count }) => (
              <HelperStatusChip key={status} status={status}>{helperCountText(status, count)}</HelperStatusChip>
            ))}
          </span>
          <ChevronDown size={12} aria-hidden="true"
            className={cn("shrink-0 text-ink-tertiary transition-transform duration-150 motion-reduce:transition-none", folded && "-rotate-90 rtl:rotate-90")} />
        </button>
        <ul id={bodyId} hidden={folded} className="max-h-60 divide-y divide-hairline/40 overflow-y-auto overscroll-contain border-t border-hairline/40">
          {rows.map((entry) => <HelperRow key={entry.id} entry={entry} chatBotId={lead.id} botOf={botOf} actions={actions} />)}
        </ul>
      </section>
    </div>
  );
}
