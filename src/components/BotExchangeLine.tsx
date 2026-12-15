import { use, useState } from "react";
import { Square } from "lucide-react";
import { exchangeStatusText } from "@/lib/bot-exchange-words";
import { exchangeEnded } from "@/lib/bot-exchanges";
import { t } from "@/lib/i18n";
import { BotExchangesContext } from "@/lib/use-bot-exchanges";
import { ApiError } from "@/state/api";

/** Under an opened exchange: how it stands, and Stop while the helper still works on it. */
export function BotExchangeStatus({ id }: { id: string }) {
  const { exchanges, stop } = use(BotExchangesContext);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entry = exchanges.find((candidate) => candidate.id === id);
  if (!entry) return null;
  const stoppable = !exchangeEnded(entry.state);
  const stopNow = async () => {
    setStopping(true);
    setError(null);
    try {
      await stop(entry.id);
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : 0;
      setError(status === 403 ? t("chat.botExchange.notYours") : status === 404 ? t("chat.botExchange.gone") : t("chat.botExchange.stopFailed"));
    } finally {
      setStopping(false);
    }
  };
  const statusText = exchangeStatusText(entry);
  return (
    <div data-bot-exchange-status={entry.state} className="chat-column mx-auto flex w-full items-center gap-3 px-4 pb-4 pt-2">
      <div className="min-w-0 flex-1">
        <p role="status" dir="auto" className="truncate text-[13px] leading-[18px] text-ink-secondary" title={statusText}>{statusText}</p>
        {error && <p role="alert" className="text-[12px] leading-4 text-danger">{error}</p>}
      </div>
      {stoppable && (
        <button type="button" data-bot-exchange-stop onClick={stopNow} disabled={stopping}
          className="ui-button ui-button-pill shrink-0">
          <Square size={12} aria-hidden="true" className="fill-current" />
          {stopping ? t("chat.botExchange.stopping") : t("chat.stop")}
        </button>
      )}
    </div>
  );
}
