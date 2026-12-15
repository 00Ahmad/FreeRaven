import type { LocaleKey } from "@/locales";
import type { BotExchangeEntry, ExchangeState } from "./bot-exchanges";
import { exchangeStatusText } from "./bot-exchange-words";
import { t } from "./i18n";

export type HelperStatus = "needs-you" | "working" | "waiting" | "done" | "failed" | "stopped" | "expired";

export const HELPER_STATUSES: readonly HelperStatus[] = ["needs-you", "working", "waiting", "done", "failed", "stopped", "expired"];

const STATUS: Record<ExchangeState, HelperStatus> = {
  "needs-you": "needs-you",
  working: "working",
  asking: "waiting",
  answered: "done",
  failed: "failed",
  stopped: "stopped",
  expired: "expired",
};

const WORD: Record<HelperStatus, LocaleKey> = {
  "needs-you": "needsYou.title",
  working: "chat.handoff.working",
  waiting: "task.waiting",
  done: "chat.handoff.done",
  failed: "chat.handoff.failed",
  stopped: "handoff.end.stopped",
  expired: "handoff.end.expired",
};

const COUNT: Record<HelperStatus, { one: LocaleKey; other: LocaleKey }> = {
  "needs-you": { one: "chat.helpers.count.needsYou.one", other: "chat.helpers.count.needsYou.other" },
  working: { one: "sidebar.attention.working", other: "sidebar.attention.working" },
  waiting: { one: "chat.helpers.count.waiting", other: "chat.helpers.count.waiting" },
  done: { one: "chat.helpers.count.done", other: "chat.helpers.count.done" },
  failed: { one: "chat.helpers.count.failed", other: "chat.helpers.count.failed" },
  stopped: { one: "chat.helpers.count.stopped", other: "chat.helpers.count.stopped" },
  expired: { one: "chat.helpers.count.expired", other: "chat.helpers.count.expired" },
};

const SUBTITLE_MAX = 140;

export const helperStatus = (state: ExchangeState): HelperStatus => STATUS[state];

export const helperStatusWord = (status: HelperStatus): string => t(WORD[status]);

export const helperCountText = (status: HelperStatus, count: number): string =>
  t(count === 1 ? COUNT[status].one : COUNT[status].other, { count });

const rank = (entry: BotExchangeEntry) => HELPER_STATUSES.indexOf(helperStatus(entry.state));

export function helperRows(entries: readonly BotExchangeEntry[]): BotExchangeEntry[] {
  return [...entries].sort((a, b) => rank(a) - rank(b) || a.createdAt - b.createdAt);
}

export function helperCounts(entries: readonly BotExchangeEntry[]): Array<{ status: HelperStatus; count: number }> {
  return HELPER_STATUSES.flatMap((status) => {
    const count = entries.filter((entry) => helperStatus(entry.state) === status).length;
    return count ? [{ status, count }] : [];
  });
}

export const helperBotCount = (entries: readonly BotExchangeEntry[]): number => new Set(entries.map((entry) => entry.helper.botId)).size;

export function helpersTitle(lead: string, entries: readonly BotExchangeEntry[]): string {
  const count = helperBotCount(entries);
  return t(count === 1 ? "chat.helpers.title.one" : "chat.helpers.title.other", { lead, count });
}

export function clipText(text: string, limit = SUBTITLE_MAX): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1).trimEnd()}…`;
}

export function helperTask(entry: Pick<BotExchangeEntry, "threadTitle">): string | undefined {
  return entry.threadTitle ? clipText(entry.threadTitle) || undefined : undefined;
}

export function helperSubtitle(entry: BotExchangeEntry, now?: number): string {
  const question = entry.question?.trim(), result = entry.result?.trim();
  if (entry.state === "needs-you" && question) return clipText(question);
  if (entry.state === "answered" && result) return clipText(result);
  return exchangeStatusText(entry, now);
}
