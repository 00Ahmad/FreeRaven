import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { addFromShelf, publishToShelf, readShelf, removeFromShelf, type ShelfEntry, type ShelfKind } from "@/lib/bot-shelf";
import { t } from "@/lib/i18n";
import { useShowThreads } from "@/lib/thread-preferences";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { openBot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
import { PublishBotSheet } from "./PublishBotSheet";
import { ShelfCard } from "./ShelfCard";

export function BotLibraryPanel() {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const [shelf, setShelf] = useState<ShelfEntry[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => readShelf().then(setShelf).catch(() => {}), []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (name: string, work: () => Promise<void>) => {
    setBusy(name); setError(null); setNote(null);
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setBusy(null);
  };
  const publish = (botId: string, kind: ShelfKind) => run("publish", async () => {
    await publishToShelf(botId, kind);
    setPublishing(false);
    setNote(t("builder.published"));
    await reload();
  });
  const add = (id: string) => run(`add-${id}`, async () => {
    const bot = await addFromShelf(id);
    dispatch({ type: "botPatched", bot });
    openBot(dispatch, bot, showThreads);
    showToolsOverlay(null);
  });
  const remove = (id: string) => run(`remove-${id}`, async () => { await removeFromShelf(id); await reload(); });

  return (
    <div className="flex flex-col gap-4" data-bot-library="">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink/60">{t("builder.localOnly")}</p>
        <button type="button" onClick={() => setPublishing(true)} disabled={busy !== null}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-50">
          <Plus size={14} aria-hidden="true" />{t("builder.publish")}
        </button>
      </div>
      {shelf.length === 0
        ? <p className="py-8 text-center text-[13px] text-ink-secondary">{t("builder.shelfEmpty")}</p>
        : <div className="grid gap-2 sm:grid-cols-2">
          {shelf.map((entry) => (
            <ShelfCard key={entry.id} entry={entry} disabled={busy !== null} onAdd={() => void add(entry.id)} onRemove={() => void remove(entry.id)} />
          ))}
        </div>}
      {note && <p role="status" className="text-xs text-ink/70">{note}</p>}
      {error && !publishing && <p role="alert" className="text-xs text-danger">{error}</p>}
      {publishing && <PublishBotSheet busy={busy === "publish"} error={error} onPublish={(botId, kind) => void publish(botId, kind)} onClose={() => setPublishing(false)} />}
    </div>
  );
}
