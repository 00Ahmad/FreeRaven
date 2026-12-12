import { useCallback, useEffect, useState } from "react";
import { Bot as BotIcon, Code2, Loader2, MessageSquare, Trash2 } from "lucide-react";

import { t } from "@/lib/i18n";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { useShowThreads } from "@/lib/thread-preferences";
import { api, openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

interface ShelfEntry { id: string; kind: "chat" | "code"; name: string; description: string; files: number; publishedAt: string }

/** The Bot Builder: chat with the AI to make a chat bot or a code bot, then keep it on this computer's Bot Library shelf. */
export function BotBuilderPanel() {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const bots = useStoreSelector((s) => s.bots);
  const [shelf, setShelf] = useState<ShelfEntry[]>([]);
  const [botId, setBotId] = useState("");
  const [kind, setKind] = useState<"chat" | "code">("chat");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => api<{ bots: ShelfEntry[] }>("/api/bot-shelf").then((r) => setShelf(r.bots)).catch(() => {}), []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (name: string, work: () => Promise<void>) => {
    setBusy(name); setError(null); setNote(null);
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setBusy(null);
  };
  const talk = (mode: "chat" | "code") => run(`talk-${mode}`, async () => {
    const response = await api<{ bot: Bot }>("/api/bot-builder", { method: "POST", body: "{}" });
    dispatch({ type: "botPatched", bot: response.bot });
    openBot(dispatch, response.bot, showThreads);
    showToolsOverlay(null);
  });
  const publish = () => run("publish", async () => {
    await api("/api/bot-shelf", { method: "POST", body: JSON.stringify({ botId, kind }) });
    setNote(t("builder.published")); await reload();
  });
  const install = (id: string) => run(`install-${id}`, async () => {
    const response = await api<{ bot: Bot }>(`/api/bot-shelf/${id}/install`, { method: "POST", body: "{}" });
    dispatch({ type: "botPatched", bot: response.bot });
    openBot(dispatch, response.bot, showThreads);
    showToolsOverlay(null);
  });
  const remove = (id: string) => run(`remove-${id}`, async () => { await api(`/api/bot-shelf/${id}`, { method: "DELETE" }); await reload(); });

  const card = "flex flex-1 flex-col items-start gap-1 rounded-lg border border-ink/10 p-4 text-left hover:bg-raised-hover disabled:opacity-60";
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("builder.makeTitle")}</h3>
        <p className="text-xs text-ink/70">{t("builder.makeHint")}</p>
        <div className="flex gap-3">
          <button type="button" className={card} disabled={busy !== null} onClick={() => void talk("chat")}>
            <MessageSquare className="size-5" /><span className="text-sm font-medium">{t("builder.chatBot")}</span>
            <span className="text-xs text-ink/70">{t("builder.chatBotHint")}</span>
          </button>
          <button type="button" className={card} disabled={busy !== null} onClick={() => void talk("code")}>
            <Code2 className="size-5" /><span className="text-sm font-medium">{t("builder.codeBot")}</span>
            <span className="text-xs text-ink/70">{t("builder.codeBotHint")}</span>
          </button>
        </div>
        {(busy === "talk-chat" || busy === "talk-code") && <Loader2 className="size-4 animate-spin" />}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("builder.publishTitle")}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t("builder.pickBot")} value={botId} onChange={(e) => setBotId(e.target.value)} className="rounded-md border border-ink/15 bg-transparent px-2 py-1 text-sm">
            <option value="">{t("builder.pickBot")}</option>
            {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
          </select>
          <select aria-label={t("builder.kind")} value={kind} onChange={(e) => setKind(e.target.value as "chat" | "code")} className="rounded-md border border-ink/15 bg-transparent px-2 py-1 text-sm">
            <option value="chat">{t("builder.chatBot")}</option>
            <option value="code">{t("builder.codeBot")}</option>
          </select>
          <button type="button" disabled={!botId || busy !== null} onClick={() => void publish()} className="rounded-md bg-ink px-3 py-1 text-sm text-card disabled:opacity-50">{t("builder.publish")}</button>
        </div>
        <p className="text-xs text-ink/60">{t("builder.localOnly")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("builder.shelfTitle")}</h3>
        {shelf.length === 0 && <p className="text-xs text-ink/60">{t("builder.shelfEmpty")}</p>}
        {shelf.map((entry) => (
          <div key={entry.id} className="flex items-center gap-3 rounded-lg border border-ink/10 px-3 py-2">
            <BotIcon className="size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">{entry.name} <span className="text-xs text-ink/60">· {entry.kind === "code" ? t("builder.codeBot") : t("builder.chatBot")}</span></div>
            </div>
            <button type="button" disabled={busy !== null} onClick={() => void install(entry.id)} className="rounded-md border border-ink/15 px-2 py-1 text-xs hover:bg-raised-hover">{t("builder.install")}</button>
            <button type="button" aria-label={t("builder.remove")} disabled={busy !== null} onClick={() => void remove(entry.id)} className="rounded-md p-1 hover:bg-raised-hover"><Trash2 className="size-4" /></button>
          </div>
        ))}
      </section>
      {note && <p role="status" className="text-xs text-ink/70">{note}</p>}
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
