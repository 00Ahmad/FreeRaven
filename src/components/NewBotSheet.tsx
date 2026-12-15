import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Code2, Loader2, PenLine, Sparkles, X } from "lucide-react";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import { botRoom, stoppedAtBotLimit } from "@/lib/bot-limit";
import { startBotBuilder } from "@/lib/bot-builder";
import { t } from "@/lib/i18n";
import { closeNewBotSheet, useNewBotSheet, type NewBotSheetRequest } from "@/lib/new-bot-sheet";
import { useShowThreads } from "@/lib/thread-preferences";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useTeamPeople } from "@/state/team-people";
import { NewBotDialog } from "./lazy-screens";

export function NewBotSheetHost({ onTemplates, onImport }: { onTemplates?: () => void; onImport?: () => void }) {
  const request = useNewBotSheet();
  const [form, setForm] = useState<NewBotSheetRequest | null>(null);
  const config = useStoreSelector((state) => state.config);
  const bots = useStoreSelector((state) => state.bots);
  const atLimit = request !== null && botRoom({ config, bots }) === 0;
  useLayoutEffect(() => {
    if (atLimit && stoppedAtBotLimit({ config, bots })) closeNewBotSheet();
  }, [atLimit, config, bots]);
  return <>
    {request && !atLimit && createPortal(<NewBotSheet request={request} onTemplates={onTemplates} onImport={onImport} onForm={setForm} />, document.body)}
    {form && createPortal(<NewBotDialog quick={form} onClose={() => setForm(null)} />, document.body)}
  </>;
}

function NewBotSheet({ request, onTemplates, onImport, onForm }: {
  request: NewBotSheetRequest; onTemplates?: () => void; onImport?: () => void; onForm: (request: NewBotSheetRequest) => void;
}) {
  const dispatch = useStoreDispatch();
  const formReadsDefaults = useTeamPeople()?.admin !== false && window.ogb?.remoteClient?.active !== true;
  const showThreads = useShowThreads();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"talk" | "studio" | null>(null);
  const [error, setError] = useState<string | null>(null);
  useModalDialog(dialogRef, closeNewBotSheet);

  const builder = (studio: boolean) => {
    setBusy(studio ? "studio" : "talk"); setError(null);
    startBotBuilder(dispatch, showThreads, studio).then(closeNewBotSheet,
      (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause))).finally(() => setBusy(null));
  };
  const then = (next: () => void) => () => { closeNewBotSheet(); next(); };
  const links: Array<{ key: string; label: string; onClick: () => void }> = [
    { key: "library", label: t("builder.shelfTitle"), onClick: then(() => showToolsOverlay("botLibrary")) },
    ...(onTemplates ? [{ key: "templates", label: t("sidebar.teamLibrary"), onClick: then(onTemplates) }] : []),
    ...(onImport ? [{ key: "import", label: t("sidebar.import"), onClick: then(onImport) }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6" onMouseDown={(event) => event.target === event.currentTarget && closeNewBotSheet()}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="new-bot-sheet-title" data-new-bot-sheet=""
        className="w-full max-w-[420px] rounded-2xl border border-hairline/50 bg-panel p-5 shadow-2xl outline-none">
        <div className="relative mb-4 flex items-center justify-center">
          <h2 id="new-bot-sheet-title" className="text-[17px] font-semibold text-ink">{t("sidebar.newBot")}</h2>
          <button type="button" onClick={closeNewBotSheet} aria-label={t("common.close")} title={t("common.close")}
            className="absolute end-0 rounded-md p-1 text-ink-secondary hover:bg-control hover:text-ink"><X size={18} /></button>
        </div>
        <div className="divide-y divide-ink/[0.05] overflow-hidden rounded-xl bg-card">
          <Choice icon={<Sparkles size={18} />} title={t("builder.makeTitle")} hint={t("builder.startHint")} main
            busy={busy === "talk"} disabled={busy !== null} onClick={() => builder(false)} data="ai" />
          <Choice icon={<Code2 size={18} />} title={t("builder.studio")} hint={t("builder.studioHint")}
            busy={busy === "studio"} disabled={busy !== null} onClick={() => builder(true)} data="studio" />
          <Choice icon={<PenLine size={18} />} title={t("automations.newBox.yourself")} hint={t("newBot.defaults")}
            disabled={busy !== null} onClick={then(() => formReadsDefaults ? onForm(request) : dispatch({ type: "newBot", section: request.section }))} data="blank" />
        </div>
        {error && <p role="alert" className="mt-3 text-[12px] text-danger">{error}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[13px]">
          {links.map((link) => (
            <button key={link.key} type="button" data-new-bot-link={link.key} disabled={busy !== null} onClick={link.onClick}
              className="rounded-md px-1 text-accent-text hover:underline disabled:opacity-50">{link.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Choice({ icon, title, hint, main = false, busy = false, disabled, onClick, data }: {
  icon: ReactNode; title: string; hint: string; main?: boolean; busy?: boolean; disabled: boolean; onClick: () => void; data: string;
}) {
  return (
    <button type="button" data-new-bot-choice={data} disabled={disabled} onClick={onClick}
      className={main
        ? "flex w-full items-start gap-3 bg-accent px-4 py-3 text-start text-accent-ink hover:brightness-110 disabled:opacity-60"
        : "flex w-full items-start gap-3 px-4 py-3 text-start text-ink hover:bg-ink/[0.06] disabled:opacity-60"}>
      <span className={main ? "mt-0.5 shrink-0" : "mt-0.5 shrink-0 text-ink-secondary"}>{busy ? <Loader2 size={18} className="animate-spin" /> : icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium">{title}</span>
        <span className={main ? "mt-0.5 block text-[12px] opacity-85" : "mt-0.5 block text-[12px] text-ink-secondary"}>{hint}</span>
      </span>
    </button>
  );
}
