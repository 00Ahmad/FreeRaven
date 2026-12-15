import type { BotExchangeEntry } from "./bot-exchanges";
import { t } from "./i18n";
import { formatDuration } from "./usage-trace";

type Timed = Pick<BotExchangeEntry, "createdAt" | "finishedAt">;

const took = (entry: Timed, now = Date.now()) =>
  formatDuration(Math.max(1, Math.round(((entry.finishedAt ?? now) - entry.createdAt) / 1_000)) * 1_000);

export function exchangeStatusText(entry: Pick<BotExchangeEntry, "asker" | "helper" | "state"> & Timed, now?: number): string {
  const names = { asker: entry.asker.name, helper: entry.helper.name };
  switch (entry.state) {
    case "asking": return t("chat.botExchange.status.asking", names);
    case "working": return t("chat.botExchange.status.working", names);
    case "needs-you": return t("chat.botExchange.status.needsYou", names);
    case "answered": return t("chat.botExchange.status.answered", { ...names, duration: took(entry, now) });
    case "stopped": return t("chat.botExchange.status.stopped", { duration: took(entry, now) });
    case "expired": return t("chat.botExchange.status.expired", { duration: took(entry, now) });
    case "failed": return t("chat.botExchange.status.failed", names);
  }
}
