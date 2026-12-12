import { useEffect, useState } from "react";
import { Code2, Loader2, X } from "lucide-react";

import { openExternalLink } from "@/lib/app-links";
import { openCodeStudio } from "@/lib/code-studio";
import { t } from "@/lib/i18n";
import { editorUrl, loadVsCode, startVsCode } from "@/lib/vscode";
import { api, type Bot } from "@/state/store";

/** The code studio: the bot's chat stays on the left, and this pane on the right is the editor on the bot's program folder, so files the AI writes show up as it writes them. */
export function CodeStudioPanel({ bot }: { bot: Bot }) {
  const [url, setUrl] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setUrl(null); setError(null);
    (async () => {
      const place = await api<{ folder: string }>(`/api/code-studio/${bot.id}/folder`);
      const status = (await loadVsCode().catch(() => null)) ?? null;
      if (status && !status.installed) throw new Error(t("vscode.notInstalled"));
      const running = status?.running ? status : await startVsCode();
      if (!running.running || !running.port) throw new Error(running.error ?? t("vscode.failed"));
      if (live) { setFolder(place.folder); setUrl(editorUrl(running.port, place.folder)); }
    })().catch((cause) => { if (live) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, [bot.id]);

  return (
    <aside aria-label={t("studio.title")} data-code-studio={bot.id} className="flex h-full min-w-0 flex-[1.3] flex-col border-s border-hairline/40 bg-panel max-md:absolute max-md:inset-0 max-md:z-40">
      <header className="flex items-center gap-2 px-3 py-2">
        <Code2 className="size-4 shrink-0" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{t("studio.title")}{folder && <span className="ms-2 text-xs font-normal text-ink-secondary" title={folder}>{folder.split(/[\\/]/).slice(-2).join("/")}</span>}</h2>
        {url && <button type="button" onClick={() => void openExternalLink(url)} className="rounded-md border px-2 py-0.5 text-xs">{t("vscode.inBrowser")}</button>}
        <button type="button" aria-label={t("studio.close")} onClick={() => openCodeStudio(null)} className="rounded-md p-1 hover:bg-raised-hover"><X className="size-4" /></button>
      </header>
      {error && <p role="alert" className="px-3 py-2 text-xs text-red-500">{error}</p>}
      {!url && !error && <p className="flex items-center gap-2 px-3 py-2 text-xs text-ink-secondary"><Loader2 className="size-3.5 animate-spin" />{t("studio.starting")}</p>}
      {url && <iframe title={t("studio.title")} src={url} className="min-h-0 flex-1 border-0" allow="clipboard-read; clipboard-write" />}
    </aside>
  );
}
