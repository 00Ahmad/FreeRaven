import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Folder, FolderOpen, MoreHorizontal } from "lucide-react";
import type { CloudFilesBridge, CloudFilesDisk, CloudFilesState, FolderCheck, SharedFolder } from "../../../electron/cloud-sync.mjs";
import { cn } from "@/lib/cn";
import { cloudFilesBridge, useCloudFiles } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";
import { ConfirmDialog } from "../ConfirmDialog";
import { Switch } from "../SettingsPrimitives";
import { MENU_SHEET } from "../menu-recipe";
import { failureText, folderSize, folderStatus, formatBytes, refusalText } from "./cloud-files-text";
import type { PlaceHeader } from "./FilesPlaceHeader";

export type CloudSection = "shared" | "outputs";
export interface CloudSuggest { folders: string[]; onAsked: () => void }

const SETTINGS = { type: "toggleAppSettings", open: true, section: "cloudAccount" } as const;
const TITLE = { shared: "files.shared.title", outputs: "files.outputs.title" } as const;
type Run = (action: () => Promise<CloudFilesState | void>) => Promise<void>;
type Ask = { kind: "share"; check: FolderCheck } | { kind: "stop"; folder: SharedFolder } | { kind: "suggest"; checks: FolderCheck[]; chosen: string[] };

/** Security: main decides every path; this place shows main's state and passes the person's choices (tokens, folder ids). */
export function CloudFilesPlace({ section, header, suggest }: { section: CloudSection; header: PlaceHeader; suggest: CloudSuggest | null }) {
  const bridge = cloudFilesBridge();
  return <>
    {header(t(TITLE[section]))}
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-6">
        {bridge ? <CloudFiles bridge={bridge} section={section} suggest={suggest} /> : <Unavailable />}
      </div>
    </div>
  </>;
}

function Unavailable() {
  const dispatch = useStoreDispatch();
  return <div className="flex flex-col items-start gap-3">
    <p className="text-[14px] text-ink">{t("files.unavailable")}</p>
    <button type="button" className="ui-button" onClick={() => dispatch(SETTINGS)}>{t("files.openSettings")}</button>
  </div>;
}

function CloudFiles({ bridge, section, suggest }: { bridge: CloudFilesBridge; section: CloudSection; suggest: CloudSuggest | null }) {
  const folders = suggest?.folders ?? null;
  const asked = useRef(suggest?.onAsked);
  asked.current = suggest?.onAsked;
  const dispatch = useStoreDispatch();
  const [state, setState] = useCloudFiles(bridge);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const ready = state !== null && state.phase !== "unavailable";
  useEffect(() => {
    if (!ready || !folders) return;
    let live = true;
    void bridge.checkFolders(folders).then((checks) => {
      if (live) asked.current?.();
      if (live && checks.length) setAsk({ kind: "suggest", checks, chosen: checks.filter((check) => !check.refusal).map((check) => check.token) });
    }).catch((error: unknown) => { if (live) setFailed(failureText(error)); });
    return () => { live = false; };
  }, [bridge, folders, ready]);
  const run: Run = async (action) => {
    setBusy(true);
    setFailed(null);
    try { const next = await action(); if (next) setState(next); }
    catch (error) { setFailed(failureText(error)); }
    finally { setBusy(false); }
  };
  const close = () => setAsk(null);
  const share = (tokens: string[]) => { close(); void run(async () => { let next: CloudFilesState | undefined; for (const token of tokens) next = await bridge.share(token); return next; }); };
  const moreSpace = () => void run(() => bridge.moreSpace());
  if (!state) return null;
  if (state.phase === "unavailable") return <Unavailable />;
  return <>
    {(state.phase === "offline" || state.phase === "asleep") && <p role="status" data-files-phase={state.phase} className="rounded-xl bg-card px-4 py-3 text-[13px] text-ink-secondary">{t(state.phase === "asleep" ? "files.asleep" : "files.offline")}</p>}
    {state.phase === "signed-out" && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3">
      <p className="text-[13px] text-ink">{t("files.signedOut")}</p>
      <button type="button" className="ui-button" onClick={() => dispatch(SETTINGS)}>{t("files.openSettings")}</button>
    </div>}
    {failed && <p role="alert" className="text-[13px] text-danger">{failed}</p>}
    {section === "shared" ? <section aria-label={t("files.shared.title")} className="flex flex-col gap-3">
      <p className="text-[13px] leading-relaxed text-ink-secondary">{t("files.shared.help")}</p>
      {state.shared.length > 0
        ? <ul className="flex flex-col divide-y divide-hairline/40 rounded-xl bg-card">
          {state.shared.map((folder) => <FolderRow key={folder.id} folder={folder} bridge={bridge} busy={busy} run={run} onStop={() => setAsk({ kind: "stop", folder })} />)}
        </ul>
        : <p className="text-[13px] text-ink-secondary">{t("files.empty")}</p>}
      <button type="button" disabled={busy} className="ui-button self-start"
        onClick={() => void run(async () => { const check = await bridge.pickFolder(); if (check) setAsk({ kind: "share", check }); })}>{t("files.add")}</button>
      {state.disk && <Storage disk={state.disk} busy={busy} onMore={moreSpace} />}
    </section> : <section aria-label={t("files.outputs.title")} className="flex flex-col items-start gap-3 rounded-xl bg-card p-4">
      <div className="flex w-full items-start justify-between gap-4">
        <div className="min-w-0">
          <p id="files-outputs-switch" className="text-[14px] text-ink">{t("files.outputs.switch")}</p>
          <p className="mt-1 text-[12px] text-ink-secondary">{t("files.outputs.help")}</p>
        </div>
        <Switch checked={state.outputs.enabled} disabled={busy} aria-labelledby="files-outputs-switch"
          onClick={() => void run(() => bridge.setOutputs(!state.outputs.enabled))} />
      </div>
      {state.outputs.problem && <p className="text-[12px] text-danger">{state.outputs.problem}</p>}
      {state.outputs.enabled && <button type="button" className="ui-button" onClick={() => void run(() => bridge.open({ outputs: true }))}>{t("files.outputs.open")}</button>}
    </section>}
    {ask?.kind === "share" && (ask.check.refusal
      ? <FilesDialog label={refusalText(ask.check.refusal)} onClose={close}
        actions={<button type="button" autoFocus className="ui-button ui-button-primary" onClick={close}>{t("files.ok")}</button>} />
      : <ConfirmDialog open tone="neutral" icon={<FolderOpen size={18} />} title={t("files.share.title", { name: ask.check.name })}
        body={t("files.share.body", { size: folderSize(ask.check) })} confirmLabel={t("files.share.confirm")}
        onCancel={close} onConfirm={() => share([ask.check.token])} />)}
    {ask?.kind === "stop" && <ConfirmDialog open title={t("files.stop.title", { name: ask.folder.name })} body={t("files.stop.body")}
      confirmLabel={t("files.stop")} onCancel={close} onConfirm={() => { close(); void run(() => bridge.stopSharing(ask.folder.id)); }} />}
    {ask?.kind === "suggest" && <FilesDialog label={t("files.suggest.title")} onClose={close} actions={<>
      <button type="button" autoFocus className="ui-button" onClick={close}>{t("files.cancel")}</button>
      <button type="button" disabled={!ask.chosen.length} className="ui-button ui-button-primary" onClick={() => share(ask.chosen)}>{t("files.share.confirm")}</button>
    </>}>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">{t("files.suggest.body")}</p>
      <ul className="mt-3 flex max-h-72 flex-col gap-1 overflow-y-auto">
        {ask.checks.map((check, index) => <li key={`${index}:${check.pcPath}`}>
          <label className={cn("flex items-start gap-3 rounded-lg px-2 py-2", check.refusal && "opacity-50")}>
            <input type="checkbox" className="mt-1" disabled={Boolean(check.refusal)} checked={!check.refusal && ask.chosen.includes(check.token)}
              onChange={(event) => setAsk({ ...ask, chosen: event.target.checked ? [...ask.chosen, check.token] : ask.chosen.filter((token) => token !== check.token) })} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[14px] text-ink" title={check.pcPath}>{check.name}</span>
              <span className="text-[12px] text-ink-secondary">{check.refusal ? refusalText(check.refusal, true) : folderSize(check)}</span>
            </span>
          </label>
        </li>)}
      </ul>
    </FilesDialog>}
  </>;
}

function FolderRow({ folder, bridge, busy, run, onStop }: { folder: SharedFolder; bridge: CloudFilesBridge; busy: boolean; run: Run; onStop: () => void }) {
  const button = (label: string, action: () => void, primary = false) =>
    <button type="button" disabled={busy} className={cn("ui-button ui-button-sm", primary && "ui-button-primary")} onClick={action}>{label}</button>;
  const actions = folder.status === "waiting" ? button(t("files.moreSpace"), () => void run(() => bridge.moreSpace()))
    : folder.status === "confirm-deletes" ? <>
      {button(t("files.deletes.remove"), () => void run(() => bridge.answerDeletes(folder.id, true)))}
      {button(t("files.deletes.keep"), () => void run(() => bridge.answerDeletes(folder.id, false)))}
    </>
    : folder.status === "missing" ? <>
      {button(t("files.locate"), () => void run(() => bridge.locate(folder.id)), true)}
      {button(t("files.stop"), onStop)}
    </> : null;
  return <li data-files-folder={folder.status} className="flex items-start gap-3 px-4 py-3">
    <Folder size={18} className="mt-0.5 shrink-0 text-ink-secondary" />
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="truncate text-[14px] text-ink" title={folder.pcPath}>{folder.name}</span>
      <span className={cn("text-[12px]", folder.status === "problem" || folder.status === "missing" ? "text-danger" : "text-ink-secondary")}>{folderStatus(folder)}</span>
      {actions && <div className="mt-1.5 flex flex-wrap gap-2">{actions}</div>}
    </div>
    <FolderMenu name={folder.name} busy={busy} onOpen={() => void run(() => bridge.open({ folderId: folder.id }))} onStop={onStop} />
  </li>;
}

function FolderMenu({ name, busy, onOpen, onStop }: { name: string; busy: boolean; onOpen: () => void; onStop: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } };
    const onDown = (event: PointerEvent) => { if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false); };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("pointerdown", onDown); };
  }, [open]);
  const item = (label: string, action: () => void, danger = false) => <button type="button" role="menuitem" disabled={busy}
    className={cn("ui-menu-row w-full text-left", danger ? "text-danger" : "text-ink")} onClick={() => { setOpen(false); action(); }}>{label}</button>;
  return <div ref={ref} className="relative shrink-0">
    <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t("files.more", { name })}
      className="ui-icon-button hover:bg-control hover:text-ink" onClick={() => setOpen((value) => !value)}><MoreHorizontal size={16} /></button>
    {open && <div role="menu" className={cn("absolute right-0 top-full z-40 mt-1 w-[220px] overflow-hidden text-[13px]", MENU_SHEET)}>
      {item(t("files.openHere"), onOpen)}
      {item(t("files.stop"), onStop, true)}
    </div>}
  </div>;
}

function Storage({ disk, busy, onMore }: { disk: CloudFilesDisk; busy: boolean; onMore: () => void }) {
  const percent = disk.totalBytes > 0 ? Math.min(100, Math.round((disk.usedBytes / disk.totalBytes) * 100)) : 0;
  return <div className="flex flex-col gap-1.5">
    <span className="text-[12px] text-ink-secondary">{t("files.storage", { used: formatBytes(disk.usedBytes), total: formatBytes(disk.totalBytes) })}</span>
    <div className="h-1 w-full overflow-hidden rounded-full bg-control" aria-hidden="true">
      <div className={cn("h-full rounded-full", disk.warn ? "bg-warning" : "bg-accent")} style={{ width: `${percent}%` }} />
    </div>
    {disk.warn && <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] text-warning">{t("files.almostFull")}</span>
      <button type="button" disabled={busy} className="ui-button ui-button-sm" onClick={onMore}>{t("files.moreSpace")}</button>
    </div>}
  </div>;
}

function FilesDialog({ label, children, actions, onClose }: { label: string; children?: ReactNode; actions: ReactNode; onClose: () => void }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); close.current(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div role="dialog" aria-modal="true" aria-labelledby="files-dialog-label" className="w-full max-w-[440px] rounded-2xl border border-hairline/50 bg-panel p-5 shadow-2xl">
      <h2 id="files-dialog-label" className="text-[15px] font-semibold text-ink">{label}</h2>
      {children}
      <div className="mt-5 flex justify-end gap-2">{actions}</div>
    </div>
  </div>, document.body);
}
