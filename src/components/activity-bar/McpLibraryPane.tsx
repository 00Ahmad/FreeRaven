import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Plug } from "lucide-react";

import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { addMcpFromLibrary, listMcpServerNames, mcpNeedsInput, removeMcpServer } from "@/lib/mcp-library-install";
import { MCP_LIBRARY, MCP_LIBRARY_CATEGORIES } from "../../../shared/mcp-library";
import { McpServersPanel } from "../McpServersPanel";
import { ExtensionHead, ExtensionsView, PRIMARY_BUTTON, QUIET_BUTTON, type ExtensionItem } from "./ExtensionsView";

const GROUPS = new Map<string, string>(MCP_LIBRARY_CATEGORIES.map((each) => [each.id, each.label]));

function useMcpServerNames() {
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { setNames(await listMcpServerNames()); setError(null); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { names, error, refresh };
}

function McpDetail({ item, installed, onChanged }: { item: ExtensionItem; installed: boolean; onChanged: () => Promise<void> }) {
  const entry = MCP_LIBRARY.find((each) => each.id === item.id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"add" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!entry) return <McpCustomDetail item={item} onChanged={onChanged} />;
  const missing = (entry.needs ?? []).some((key) => !values[key]?.trim()) || mcpNeedsInput(entry, values);
  const run = async (kind: "add" | "remove") => {
    setBusy(kind); setError(null);
    try {
      if (kind === "add") await addMcpFromLibrary(entry.id, values); else await removeMcpServer(entry.id);
      await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setBusy(null);
  };
  return (
    <article data-extension-article={entry.id}>
      <ExtensionHead item={item} actions={<>
        {installed ? (
          <button type="button" data-extension-action="uninstall" disabled={busy !== null} onClick={() => void run("remove")} className={QUIET_BUTTON}>
            {busy === "remove" ? t("extensions.removing") : t("extensions.uninstall")}
          </button>
        ) : (
          <button type="button" data-extension-action="install" disabled={busy !== null || missing} onClick={() => void run("add")} className={PRIMARY_BUTTON}>
            {busy === "add" && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}{busy === "add" ? t("extensions.installing") : t("extensions.install")}
          </button>
        )}
        <button type="button" onClick={() => void openExternalLink(entry.homepage)} className={cn(QUIET_BUTTON, "gap-1")}>{t("extensions.website")}<ExternalLink size={12} aria-hidden="true" /></button>
      </>} />
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
      <p className="mt-5 text-[14px] leading-[22px] text-ink">{entry.description}</p>
      {!installed && entry.needs?.length ? (
        <section className="mt-5" aria-label={t("extensions.needs")}>
          <h3 className="text-[13px] font-medium text-ink">{t("extensions.needs")}</h3>
          <div className="mt-2 flex flex-col gap-2">
            {entry.needs.map((key) => (
              <label key={key} className="block">
                <span className="mb-1 block font-mono text-[12px] text-ink-secondary">{key}</span>
                <input value={values[key] ?? ""} onChange={(event) => setValues((now) => ({ ...now, [key]: event.target.value }))} autoComplete="off" spellCheck={false}
                  className="h-8 w-full rounded-lg bg-inset px-3 font-mono text-[13px] text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" />
              </label>
            ))}
          </div>
        </section>
      ) : null}
      <section className="mt-5" aria-label={t("extensions.setupLine")}>
        <h3 className="text-[13px] font-medium text-ink">{t("extensions.setupLine")}</h3>
        <code className="mt-2 block overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-inset px-3 py-2 font-mono text-[12px] leading-[18px] text-ink-secondary">{entry.paste}</code>
      </section>
    </article>
  );
}

function McpCustomDetail({ item, onChanged }: { item: ExtensionItem; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true); setError(null);
    try { await removeMcpServer(item.id); await onChanged(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setBusy(false);
  };
  return (
    <article data-extension-article={item.id}>
      <ExtensionHead item={item} actions={<button type="button" data-extension-action="uninstall" disabled={busy} onClick={() => void remove()} className={QUIET_BUTTON}>{t("extensions.uninstall")}</button>} />
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
      <p className="mt-5 text-[14px] leading-[22px] text-ink">{t("extensions.mcp.custom")}</p>
    </article>
  );
}

/** The MCP library as an Extensions-style view: the catalog and the servers already added in one searchable list, with a second page for the full server manager. */
export function McpLibraryPane() {
  const { names, error, refresh } = useMcpServerNames();
  const [page, setPage] = useState<"library" | "servers">("library");
  const items = useMemo<ExtensionItem[]>(() => {
    const have = new Set((names ?? []).map((name) => name.toLowerCase()));
    const catalog = MCP_LIBRARY.map((entry): ExtensionItem => ({
      id: entry.id, name: entry.name, description: entry.description, group: GROUPS.get(entry.category) ?? entry.category, installed: have.has(entry.id.toLowerCase()),
      note: t("extensions.mcp.added"),
      quickInstall: !entry.needs?.length && !mcpNeedsInput(entry, {}) ? async () => { await addMcpFromLibrary(entry.id, {}); await refresh(); } : undefined,
    }));
    const known = new Set(MCP_LIBRARY.map((entry) => entry.id.toLowerCase()));
    const own = (names ?? []).filter((name) => !known.has(name.toLowerCase()))
      .map((name): ExtensionItem => ({ id: name, name, description: t("extensions.mcp.custom"), group: t("extensions.mcp.yours"), installed: true, note: t("extensions.mcp.yours") }));
    return [...own, ...catalog];
  }, [names, refresh]);
  const switcher = (
    <div role="group" aria-label={t("activityBar.mcp")} className="flex shrink-0 rounded-full bg-inset p-0.5 text-[12px]">
      {(["library", "servers"] as const).map((id) => (
        <button key={id} type="button" aria-pressed={page === id} onClick={() => setPage(id)}
          className={cn("rounded-full px-2.5 py-0.5 font-medium", page === id ? "bg-raised text-ink shadow-sm" : "text-ink-secondary hover:text-ink")}>
          {t(id === "library" ? "extensions.page.library" : "extensions.page.servers")}
        </button>
      ))}
    </div>
  );
  if (page === "servers") {
    return (
      <div data-mcp-pane="servers" className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-app px-6 py-4">
        <div className="mb-3 flex items-center gap-3"><h1 className="flex-1 text-[17px] font-semibold tracking-[-0.01em] text-ink">{t("activityBar.mcp")}</h1>{switcher}</div>
        <McpServersPanel embedded refreshKey={names?.length ?? 0} />
      </div>
    );
  }
  return (
    <ExtensionsView title={t("activityBar.mcp")} subtitle={t("extensions.mcp.subtitle")} searchLabel={t("extensions.mcp.search")} items={items}
      loading={names === null && !error} error={error} toolbar={switcher} emptyIcon={Plug}
      detail={(item) => <McpDetail key={item.id} item={item} installed={item.installed} onChanged={refresh} />} />
  );
}
