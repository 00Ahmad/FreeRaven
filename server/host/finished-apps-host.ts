import { join } from "node:path";
import { inChargeOf } from "../../shared/department-reach.ts";
import { PAGE_MAX_BYTES, PAGE_MAX_FILES } from "../../shared/published-page.ts";
import type { Coordinator } from "../coordinator.ts";
import { createFinishedApps } from "../finished-apps/finished-apps.ts";
import type { Lead } from "../finished-apps/job.ts";
import { createLedger } from "../finished-apps/ledger.ts";
import type { createPublishedPages } from "../pages/service.ts";
import { serverLine } from "../server-lines.ts";
import type { Store } from "../store.ts";

export interface FinishedAppsHostDeps {
  dataDir: string;
  taskWorkspaces: string;
  store: Store;
  coordinator(): Pick<Coordinator, "inThread" | "node" | "job">;
  pages(): Pick<ReturnType<typeof createPublishedPages>, "store" | "publisher">;
  enabled(): boolean;
  languageOf(threadId: string): string | undefined;
}

export function createFinishedAppsHost(deps: FinishedAppsHostDeps) {
  const { store } = deps;
  const say = ({ botId, threadId }: Lead, message: Pick<Parameters<Store["appendMessage"]>[1], "text" | "publishedPage">): string | null =>
    store.taskByThread(botId, threadId) ? store.appendMessage(threadId, { role: "bot", kind: "text", ...message }).id : null;
  return createFinishedApps({
    enabled: deps.enabled,
    coordinator: deps.coordinator,
    isLead: (botId) => {
      const bot = store.bot(botId), department = bot?.section?.trim();
      return Boolean(bot && department && !bot.hidden && inChargeOf(bot, department) && !bot.toolsOff?.includes("pages"));
    },
    folderOf: ({ botId, threadId }) => {
      const task = store.taskByThread(botId, threadId);
      return task ? task.cwd ?? join(deps.taskWorkspaces, botId, threadId) : null;
    },
    pages: { list: () => deps.pages().store.list() },
    publish: (input) => deps.pages().publisher.publishFiles(input),
    ledger: createLedger(join(deps.dataDir, "finished-apps.json")),
    cardsIn: (threadId) => store.messagesFor(threadId).flatMap((message) => message.publishedPage ?? []),
    showAdded: (askedIn, card) => say(askedIn, { publishedPage: card,
      text: `${serverLine(deps.languageOf(askedIn.threadId), "server.finishedApps.added", { title: card.title })} ${card.url ?? ""}`.trim() }),
    tellProblem: (askedIn, title, problem) => void say(askedIn, {
      text: serverLine(deps.languageOf(askedIn.threadId), `server.finishedApps.${problem}`, { title, size: PAGE_MAX_BYTES / 1024 / 1024, files: PAGE_MAX_FILES }) }),
    untitled: ({ threadId }) => serverLine(deps.languageOf(threadId), "server.finishedApps.untitled"),
    log: (line) => console.error("finished apps:", line),
  });
}
