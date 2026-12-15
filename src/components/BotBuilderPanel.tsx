import { useState } from "react";
import { ChevronRight, Code2, Library, Loader2, MessageSquare } from "lucide-react";

import { t } from "@/lib/i18n";
import { startBotBuilder } from "@/lib/bot-builder";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { useShowThreads } from "@/lib/thread-preferences";
import { useStoreDispatch } from "@/state/store-select";

/** The Bot Builder: chat with the AI to make a chat bot or a code bot; finished bots go to the Bot Library. */
export function BotBuilderPanel() {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const [busy, setBusy] = useState<"talk" | "studio" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const talk = async (studio = false) => {
    setBusy(studio ? "studio" : "talk"); setError(null);
    try { await startBotBuilder(dispatch, showThreads, studio); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setBusy(null);
  };

  const card = "flex flex-col items-start gap-1 rounded-lg border border-ink/10 p-4 text-left hover:bg-raised-hover disabled:opacity-60";
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("builder.makeTitle")}</h3>
        <p className="text-xs text-ink/70">{t("builder.makeHint")}</p>
        <button type="button" className={card} disabled={busy !== null} onClick={() => void talk()}>
          <MessageSquare className="size-5" /><span className="text-sm font-medium">{t("builder.start")}</span>
          <span className="text-xs text-ink/70">{t("builder.startHint")}</span>
        </button>
        <button type="button" className={card} disabled={busy !== null} onClick={() => void talk(true)}>
          <Code2 className="size-5" /><span className="text-sm font-medium">{t("builder.studio")}</span>
          <span className="text-xs text-ink/70">{t("builder.studioHint")}</span>
        </button>
        {busy !== null && <Loader2 className="size-4 animate-spin" />}
      </section>

      <button type="button" data-builder-library="" onClick={() => showToolsOverlay("botLibrary")}
        className="flex items-center gap-3 rounded-lg border border-ink/10 px-4 py-3 text-left hover:bg-raised-hover">
        <Library className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{t("builder.shelfTitle")}</span>
          <span className="block text-xs text-ink/70">{t("builder.publishTitle")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink/60 rtl:-scale-x-100" />
      </button>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
