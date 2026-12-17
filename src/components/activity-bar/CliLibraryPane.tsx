import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, RefreshCw, SquareTerminal } from "lucide-react";

import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { installCliTool, loadCliLibrary, uninstallCliTool, type CliLibraryState } from "@/lib/cli-library";
import { t } from "@/lib/i18n";
import { CLI_CATEGORIES, CLI_LIBRARY, type CliManager } from "../../../shared/cli-library";
import { ExtensionHead, ExtensionsView, PRIMARY_BUTTON, QUIET_BUTTON, type ExtensionItem } from "./ExtensionsView";

const GROUPS = new Map<string, string>(CLI_CATEGORIES.map((each) => [each.id, each.label]));

function CliDetail({ item, managers, onResult }: {
  item: ExtensionItem;
  managers: readonly CliManager[];
  onResult: (id: string, status: { id: string; installed: boolean; version?: string }) => void;
}) {
  const entry = CLI_LIBRARY.find((each) => each.id === item.id)!;
  const [busy, setBusy] = useState<"install" | "uninstall" | null>(null);
  const [confirming, setConfirming] = useState<"install" | "uninstall" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const manager = managers.find((each) => entry.install[each]);
  const run = async (kind: "install" | "uninstall") => {
    if (!manager) return;
    setConfirming(null); setBusy(kind); setMessage(null);
    const answer = kind === "install" ? await installCliTool(entry.id, manager) : await uninstallCliTool(entry.id, manager);
    setBusy(null);
    if (answer.ok) {
      onResult(entry.id, answer.status);
      setMessage({ ok: true, text: t(kind === "install" ? "cliLibrary.installed" : "extensions.cli.removed", { manager: answer.manager }) });
    } else setMessage({ ok: false, text: answer.error });
  };
  const actions = busy ? (
    <span role="status" className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary"><Loader2 size={13} className="animate-spin" aria-hidden="true" />{t(busy === "install" ? "cliLibrary.installing" : "extensions.removing")}</span>
  ) : confirming && manager ? (
    <>
      <button type="button" data-extension-action={`confirm-${confirming}`} onClick={() => void run(confirming)} className={confirming === "install" ? PRIMARY_BUTTON : QUIET_BUTTON}>
        {t(confirming === "install" ? "cliLibrary.confirm" : "extensions.cli.confirmRemove", { manager })}
      </button>
      <button type="button" onClick={() => setConfirming(null)} className={QUIET_BUTTON}>{t("cliLibrary.cancel")}</button>
    </>
  ) : item.installed ? (
    manager ? <button type="button" data-extension-action="uninstall" onClick={() => setConfirming("uninstall")} className={QUIET_BUTTON}>{t("extensions.uninstall")}</button> : null
  ) : manager ? (
    <button type="button" data-extension-action="install" onClick={() => setConfirming("install")} className={PRIMARY_BUTTON}>{t("extensions.install")}</button>
  ) : <button type="button" onClick={() => void openExternalLink(entry.homepage)} className={QUIET_BUTTON}>{t("cliLibrary.manual")}</button>;
  return (
    <article data-extension-article={entry.id}>
      <ExtensionHead item={item} actions={<>{actions}<button type="button" onClick={() => void openExternalLink(entry.homepage)} className={cn(QUIET_BUTTON, "gap-1")}>{t("extensions.website")}<ExternalLink size={12} aria-hidden="true" /></button></>} />
      {message && <p role="status" className={cn("mt-3 text-[13px]", message.ok ? "text-success" : "text-danger")}>{message.text}</p>}
      <p className="mt-5 text-[14px] leading-[22px] text-ink">{entry.description}</p>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13px]">
        <dt className="text-ink-tertiary">{t("extensions.cli.command")}</dt><dd className="font-mono text-ink-secondary">{entry.bin}</dd>
        {item.installed && item.note && <><dt className="text-ink-tertiary">{t("extensions.cli.version")}</dt><dd className="min-w-0 truncate font-mono text-ink-secondary">{item.note}</dd></>}
        <dt className="text-ink-tertiary">{t("extensions.cli.installers")}</dt>
        <dd className="text-ink-secondary">{Object.keys(entry.install).join(", ")}</dd>
      </dl>
    </article>
  );
}

/** The CLI library in the Extensions manner: what is on this computer, and what can be installed with a package manager found here. */
export function CliLibraryPane() {
  const [state, setState] = useState<CliLibraryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async (force = false) => {
    setLoading(true); setError(null);
    try { setState(await loadCliLibrary(force)); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const items = useMemo<ExtensionItem[]>(() => {
    const status = new Map((state?.statuses ?? []).map((each) => [each.id, each]));
    return CLI_LIBRARY.map((entry): ExtensionItem => {
      const found = status.get(entry.id);
      return { id: entry.id, name: entry.name, description: entry.description, group: GROUPS.get(entry.category) ?? entry.category,
        installed: found?.installed === true, note: found?.version ?? t("cliLibrary.onThisComputer") };
    });
  }, [state]);
  const settle = (id: string, next: { id: string; installed: boolean; version?: string }) =>
    setState((now) => now && { ...now, statuses: now.statuses.some((each) => each.id === id) ? now.statuses.map((each) => (each.id === id ? next : each)) : [...now.statuses, next] });
  return (
    <ExtensionsView title={t("activityBar.cli")} subtitle={state ? t("cliLibrary.summary", { installed: state.statuses.filter((each) => each.installed).length, total: state.tools, managers: state.managers.join(", ") || "-" }) : t("cliLibrary.subtitle")}
      searchLabel={t("cliLibrary.search")} emptyIcon={SquareTerminal} items={items} loading={loading} error={error}
      toolbar={<button type="button" onClick={() => void refresh(true)} disabled={loading} aria-label={t("cliLibrary.refresh")} title={t("cliLibrary.refresh")}
        className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] hover:text-ink disabled:opacity-40"><RefreshCw size={14} className={cn(loading && "animate-spin")} aria-hidden="true" /></button>}
      detail={(item) => <CliDetail key={item.id} item={item} managers={state?.managers ?? []} onResult={settle} />} />
  );
}
