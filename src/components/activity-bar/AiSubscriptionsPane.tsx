import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search } from "lucide-react";

import { EngineSetup } from "../EngineSetup";
import { setupFor } from "../onboarding/ConnectAi";
import { InstanceProviderMark } from "../ProviderIcons";
import { ProviderTile, moreProviders, offeredProviders, providerConnected } from "../setup-wizard/ProviderTiles";
import { searchProviders } from "../setup-wizard/MoreWays";
import { engineDisplayName } from "@/lib/engine-name";
import { t } from "@/lib/i18n";
import { sameFields, useStoreSelector } from "@/state/store-select";

/** The AIs a person signs in to, as the setup wizard shows them: tap a tile and it installs the app and signs in. An AI that
 * cannot do that in one tap is under "More ways to connect", with its own setup shown right here. */
export function AiSubscriptionsPane() {
  const instances = useStoreSelector((state) => state.instances, sameFields);
  const tiles = offeredProviders(instances);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = chosenId ? instances.find((instance) => instance.instanceId === chosenId) ?? null : null;
  const connected = instances.filter(providerConnected).length;
  const subtitle = connected === 0 ? t("extensions.ai.subtitle") : connected === 1 ? t("extensions.ai.connected.one") : t("extensions.ai.connected.many", { count: connected });
  const more = useMemo(() => searchProviders(moreProviders(instances), query), [instances, query]);

  if (chosen) {
    return (
      <div data-ai-pane="setup" className="h-full min-h-0 flex-1 overflow-y-auto bg-app">
        <div className="mx-auto max-w-[640px] px-6 py-6">
          <button type="button" data-ai-back="" onClick={() => setChosenId(null)} className="mb-3 inline-flex items-center gap-1 rounded-full text-[13px] text-ink-secondary hover:text-ink">
            <ChevronLeft size={14} aria-hidden="true" className="rtl:-scale-x-100" />{t("activityBar.ai")}
          </button>
          <h1 className="mb-4 text-[20px] font-semibold tracking-[-0.01em] text-ink">{engineDisplayName(chosen)}</h1>
          <EngineSetup instance={chosen} {...setupFor(chosen)} className="border-0 bg-inset" />
        </div>
      </div>
    );
  }
  return (
    <div data-ai-pane="list" className="h-full min-h-0 flex-1 overflow-y-auto bg-app">
      <div className="mx-auto max-w-[760px] px-6 py-6">
        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.02em] text-ink">{t("activityBar.ai")}</h1>
        <p data-ai-subtitle="" className="mt-1 text-[13px] leading-[18px] text-ink-secondary">{subtitle}</p>
        {tiles.length > 0 ? (
          <div className="mt-5 grid w-full grid-cols-2 gap-3 sm:grid-cols-3" data-provider-grid="">
            {tiles.map((instance) => <ProviderTile key={instance.instanceId} instance={instance} onSetup={(one) => setChosenId(one.instanceId)} />)}
          </div>
        ) : (
          <p className="mt-6 text-[14px] text-ink-secondary" role="status">{instances.length === 0 ? t("setupWizard.ai.looking") : t("setupWizard.ai.none")}</p>
        )}
        <section className="mt-8" aria-label={t("setupWizard.ai.more")}>
          <h2 className="text-[13px] font-medium text-ink">{t("setupWizard.ai.more")}</h2>
          <label className="relative mt-2 block">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
            <input type="search" data-more-search="" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("setupWizard.ai.moreSearch")} aria-label={t("setupWizard.ai.moreSearch")}
              className="h-9 w-full rounded-xl bg-inset pl-9 pr-3 text-[14px] text-ink outline-none placeholder:text-ink-tertiary focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" />
          </label>
          <ul className="mt-2" data-more-list="">
            {more.map((instance) => (
              <li key={instance.instanceId}>
                <button type="button" data-more-provider={instance.driverKind} onClick={() => setChosenId(instance.instanceId)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors duration-150 hover:bg-ink/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus motion-reduce:transition-none">
                  <span className="flex size-[18px] shrink-0 items-center justify-center"><InstanceProviderMark instance={instance} size={18} /></span>
                  <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{engineDisplayName(instance)}</span>
                  {providerConnected(instance) ? <Check size={14} className="shrink-0 text-success" aria-label={t("setupWizard.ai.connected")} /> : <ChevronRight size={14} className="shrink-0 text-ink-tertiary rtl:-scale-x-100" aria-hidden="true" />}
                </button>
              </li>
            ))}
            {more.length === 0 && <li className="px-2 py-6 text-center text-[13px] text-ink-secondary" role="status">{t("setupWizard.ai.moreNone")}</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
