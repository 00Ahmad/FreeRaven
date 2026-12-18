import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { EngineSetup } from "@/components/EngineSetup";
import { setupFor } from "@/components/onboarding/ConnectAi";
import { InstanceProviderMark } from "@/components/ProviderIcons";
import { engineDisplayName } from "@/lib/engine-name";
import { t } from "@/lib/i18n";
import { sameFields, useStoreSelector } from "@/state/store-select";
import type { InstanceInfo } from "@/state/store";
import { moreProviders, providerConnected } from "./ProviderTiles";

/** The AIs that have no tile, matched against what was typed (name or kind), the ones already connected last. */
export function searchProviders(instances: readonly InstanceInfo[], query: string): InstanceInfo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (instance: InstanceInfo) => {
    const text = `${engineDisplayName(instance)} ${instance.driverKind}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  return instances.filter(hit).sort((a, b) => Number(providerConnected(a)) - Number(providerConnected(b)));
}

/** "More ways to connect": a plain, searchable list of the AIs that have no tile. Choosing one shows that AI's own setup
 * and nothing else (its steps, its command, or the field for its API key). `first` opens straight on one AI. */
export function MoreWays({ first, onClose }: { first?: string; onClose: () => void }) {
  const instances = useStoreSelector((s) => s.instances, sameFields);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(first ?? null);
  const chosen = chosenId ? instances.find((instance) => instance.instanceId === chosenId) ?? null : null;
  const list = useMemo(() => searchProviders(moreProviders(instances), query), [instances, query]);
  const title = chosen ? engineDisplayName(chosen) : t("setupWizard.ai.more");
  return (
    <div className="ui-scrim fixed inset-0 z-[60] flex items-center justify-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} data-more-ways={chosen ? "provider" : "list"}
        onKeyDown={(event) => { if (event.key !== "Escape") return; event.preventDefault(); event.stopPropagation(); if (chosen && !first) setChosenId(null); else onClose(); }}
        className="ui-modal animate-pop-in flex max-h-[min(640px,calc(100vh-32px))] w-[440px] max-w-full flex-col overflow-hidden text-left">
        <div className="flex h-[52px] shrink-0 items-center gap-1 pl-2 pr-3">
          {chosen && !first ? (
            <button type="button" data-more-back="" onClick={() => setChosenId(null)} aria-label={t("setupWizard.back")} title={t("setupWizard.back")}
              className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"><ChevronLeft size={16} /></button>
          ) : <span className="w-2" />}
          <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold leading-[22px] text-ink">{title}</h2>
          <button type="button" data-more-close="" onClick={onClose} aria-label={t("common.close")} title={t("common.close")}
            className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"><X size={16} /></button>
        </div>
        <div className="ui-modal-divider shrink-0" />
        {chosen ? (
          <div className="min-h-0 overflow-y-auto p-4 [scrollbar-width:thin]"><EngineSetup instance={chosen} {...setupFor(chosen)} className="border-0 bg-inset" /></div>
        ) : (
          <div className="flex min-h-0 flex-col p-4">
            <label className="relative block">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" aria-hidden="true" />
              <input autoFocus type="search" data-more-search="" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("setupWizard.ai.moreSearch")} aria-label={t("setupWizard.ai.moreSearch")}
                className="h-9 w-full rounded-full border-[0.5px] border-ink/10 bg-composer pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-tertiary" />
            </label>
            <ul className="mt-3 min-h-0 overflow-y-auto [scrollbar-width:thin]" data-more-list="">
              {list.map((instance) => (
                <li key={instance.instanceId}>
                  <button type="button" data-more-provider={instance.driverKind} onClick={() => setChosenId(instance.instanceId)}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-ink/[0.05]">
                    <span className="flex size-[18px] shrink-0 items-center justify-center"><InstanceProviderMark instance={instance} size={18} /></span>
                    <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{engineDisplayName(instance)}</span>
                    {providerConnected(instance) ? <Check size={14} className="shrink-0 text-success" aria-label={t("setupWizard.ai.connected")} /> : <ChevronRight size={14} className="shrink-0 text-ink-tertiary" aria-hidden="true" />}
                  </button>
                </li>
              ))}
              {list.length === 0 && <li className="px-2 py-6 text-center text-[13px] text-ink-secondary" role="status">{t("setupWizard.ai.moreNone")}</li>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
