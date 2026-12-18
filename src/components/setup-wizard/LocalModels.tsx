import { useEffect, useMemo, useState } from "react";
import { Check, Download, LoaderCircle, Search, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { api } from "@/state/store";
import { modelFit, recommendedPull, type CatalogModel, type ModelFit } from "../../../shared/local-model-catalog";
import { startDownload, useDownloads, type Download as DownloadState } from "./model-downloads";
import { WIZ_SUB, WIZ_TITLE, QuietButton } from "./wizard-ui";
import type { WizardChoices } from "./wizard-logic";

interface Catalog { ramGb: number | null; models: CatalogModel[]; huggingFaceDown: boolean }
const PATH = "/api/setup/local-models";

const FIT_STYLE: Record<ModelFit, string> = {
  great: "bg-success/15 text-success", ok: "bg-success/10 text-ink-secondary", tight: "bg-warning/15 text-warning", no: "bg-danger/10 text-danger", unknown: "hidden",
};

const sizeText = (gb: number | null): string => (gb === null ? t("setupWizard.models.sizeUnknown") : gb < 1 ? `${Math.round(gb * 1000)} MB` : `${gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB`);

function fitText(fit: ModelFit, ram: number | null): string {
  const gb = ram === null ? "" : String(Math.round(ram));
  return fit === "great" ? t("setupWizard.models.fit.great", { ram: gb }) : fit === "ok" ? t("setupWizard.models.fit.ok", { ram: gb }) : fit === "tight" ? t("setupWizard.models.fit.tight", { ram: gb }) : fit === "no" ? t("setupWizard.models.fit.no", { ram: gb }) : "";
}

function Row({ model, ram, recommended, download, onDownload }: { model: CatalogModel; ram: number | null; recommended: boolean; download: DownloadState | undefined; onDownload: () => void }) {
  const fit = modelFit(model.sizeGb, ram);
  const percent = download?.status === "pulling" ? download.percent : null;
  return (
    <li data-model={model.pull} data-download={download?.status ?? "none"} className="wiz-lift flex items-center gap-4 rounded-[18px] border border-hairline bg-control px-4 py-3.5 text-left">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{model.name}</span>
          <span className="rounded-full bg-ink/[0.07] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">{model.source === "ollama" ? t("setupWizard.models.sourceOllama") : t("setupWizard.models.sourceHf")}</span>
          {recommended && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent-text">{t("setupWizard.models.recommended")}</span>}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-ink-secondary">{model.description}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-ink-tertiary">
          <span>{sizeText(model.sizeGb)}</span>
          {fit !== "unknown" && <span className={cn("rounded-full px-2 py-0.5 font-medium", FIT_STYLE[fit])}>{fitText(fit, ram)}</span>}
        </div>
        {percent !== null && (
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={model.name}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(3, percent)}%` }} />
          </div>
        )}
        {download?.status === "failed" && <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-[12px] text-danger"><TriangleAlert size={12} aria-hidden="true" />{download.error}</p>}
      </div>
      <div className="w-[116px] shrink-0 text-right">
        {download?.status === "done" ? (
          <span className="wiz-pop inline-flex items-center gap-1.5 text-[14px] font-medium text-success"><Check size={16} strokeWidth={3} aria-hidden="true" />{t("setupWizard.models.ready")}</span>
        ) : download?.status === "pulling" || download?.status === "setup" ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary" role="status">
            <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {download.status === "setup" ? t("setupWizard.models.settingUp") : `${percent ?? 0}%`}
          </span>
        ) : (
          <button type="button" data-model-download={model.pull} onClick={onDownload} aria-label={`${download?.status === "failed" ? t("setupWizard.ai.retry") : t("setupWizard.models.download")} ${model.name}`}
            className="wiz-pill wiz-focus inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-ink">
            <Download size={14} aria-hidden="true" />{download?.status === "failed" ? t("setupWizard.ai.retry") : t("setupWizard.models.download")}
          </button>
        )}
      </div>
    </li>
  );
}

/** The browsable list of models to run on this computer: hand-picked Ollama models plus a Hugging Face search, each with
 * its size, how well it fits this computer's memory, and a Download that keeps going while the person carries on. */
export function LocalModels({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const downloads = useDownloads();

  useEffect(() => {
    let live = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api<Catalog>(`${PATH}?q=${encodeURIComponent(query.trim())}`).then((answer) => { if (live) { setCatalog(answer); setFailed(false); setLoading(false); } },
        () => { if (live) { setFailed(true); setLoading(false); } });
    }, query ? 350 : 0);
    return () => { live = false; window.clearTimeout(timer); };
  }, [query]);

  const ram = catalog?.ramGb ?? null;
  const best = useMemo(() => recommendedPull(ram), [ram]);
  const models = useMemo(() => {
    const list = catalog?.models ?? [];
    return best ? [...list.filter((model) => model.pull === best), ...list.filter((model) => model.pull !== best)] : list;
  }, [catalog, best]);
  const download = (model: CatalogModel) => {
    if (!choices.localModels.includes(model.pull)) set({ localModels: [...choices.localModels, model.pull] });
    void startDownload(model.pull);
  };

  return (
    <>
      <h1 className={WIZ_TITLE}>{t("setupWizard.models.title")}</h1>
      <p className={WIZ_SUB}>{ram !== null ? t("setupWizard.models.bodyRam", { ram: Math.round(ram) }) : t("setupWizard.models.body")}</p>
      <label className="mt-8 flex h-12 w-full items-center gap-3 rounded-full border border-hairline bg-control px-5 transition-shadow focus-within:shadow-[0_0_0_3px_var(--color-accent)] motion-reduce:transition-none">
        <Search size={18} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} data-keep-enter="" data-model-search="" spellCheck={false} autoComplete="off"
          aria-label={t("setupWizard.models.search")} placeholder={t("setupWizard.models.search")} className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-tertiary" />
        {loading && <LoaderCircle size={16} className="shrink-0 animate-spin text-ink-tertiary motion-reduce:animate-none" aria-hidden="true" />}
      </label>
      {catalog?.huggingFaceDown && query.trim() && <p className="mt-3 text-[13px] text-ink-tertiary">{t("setupWizard.models.hfDown")}</p>}
      {failed && <p role="alert" className="mt-4 text-[14px] text-ink-secondary">{t("setupWizard.models.failed")}</p>}
      <ul className="mt-5 flex max-h-[min(46vh,440px)] w-full flex-col gap-2.5 overflow-y-auto px-0.5 py-1 pr-1.5 [mask-image:linear-gradient(to_bottom,transparent,#000_14px,#000_calc(100%-28px),transparent)]" aria-busy={loading}>
        {models.map((model) => (
          <Row key={model.pull} model={model} ram={ram} recommended={model.pull === best} download={downloads.get(model.pull)} onDownload={() => download(model)} />
        ))}
      </ul>
      {!loading && !failed && models.length === 0 && (
        <div className="mt-6 text-center"><p className="text-[16px] text-ink">{t("setupWizard.models.noneTitle")}</p><p className="mt-1 text-[14px] text-ink-secondary">{t("setupWizard.models.noneBody")}</p>
          {query && <QuietButton className="mt-2" onClick={() => setQuery("")}>{t("setupWizard.models.clear")}</QuietButton>}</div>
      )}
    </>
  );
}
