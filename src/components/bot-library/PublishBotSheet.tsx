import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import type { ShelfKind } from "@/lib/bot-shelf";
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";

const pill = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-ink bg-ink text-card" : "border-ink/15 hover:bg-raised-hover"}`;

export function PublishBotSheet({ busy, error, onPublish, onClose }: {
  busy: boolean; error: string | null; onPublish: (botId: string, kind: ShelfKind) => void; onClose: () => void;
}) {
  const bots = useStoreSelector((state) => state.bots);
  const [botId, setBotId] = useState("");
  const [kind, setKind] = useState<ShelfKind>("chat");
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="publish-bot-title" data-publish-bot-sheet=""
        className="flex w-full max-w-[440px] flex-col gap-4 rounded-2xl border border-hairline/50 bg-panel p-5 text-ink shadow-2xl outline-none">
        <h2 id="publish-bot-title" className="text-[17px] font-semibold">{t("builder.publishTitle")}</h2>
        <div role="group" aria-label={t("builder.pickBot")} className="flex flex-col gap-2">
          <span className="text-[13px] text-ink-secondary">{t("builder.pickBot")}</span>
          <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
            {bots.map((bot) => (
              <button key={bot.id} type="button" aria-pressed={botId === bot.id} onClick={() => setBotId(bot.id)} className={pill(botId === bot.id)}>{bot.name}</button>
            ))}
          </div>
        </div>
        <div role="group" aria-label={t("builder.kind")} className="flex flex-col gap-2">
          <span className="text-[13px] text-ink-secondary">{t("builder.kind")}</span>
          <div className="flex gap-2">
            {(["chat", "code"] as const).map((each) => (
              <button key={each} type="button" aria-pressed={kind === each} onClick={() => setKind(each)} className={pill(kind === each)}>
                {each === "chat" ? t("builder.chatBot") : t("builder.codeBot")}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-ink/60">{t("builder.localOnly")}</p>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-[13px] text-ink-secondary hover:bg-control">{t("common.cancel")}</button>
          <button type="button" disabled={!botId || busy} onClick={() => onPublish(botId, kind)}
            className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-40">
            {busy && <Loader2 size={14} className="animate-spin" />}{t("builder.publish")}
          </button>
        </div>
      </div>
    </div>
  );
}
