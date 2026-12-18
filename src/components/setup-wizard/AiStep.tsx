import { useEffect, useState } from "react";
import { ChevronRight, Cpu } from "lucide-react";
import type { InstanceInfo } from "@/state/store";
import { t } from "@/lib/i18n";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { MoreWays } from "./MoreWays";
import { ProviderTile, offeredProviders, providerConnected, tileName } from "./ProviderTiles";
import { useDownloads } from "./model-downloads";
import type { WizardChoices } from "./wizard-logic";
import { QuietButton, WIZ_CARD, WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

/** The names of the AIs signed in right now, for the last screen's summary. */
export function useConnectedNames(): string[] {
  const instances = useStoreSelector((s) => s.instances, sameFields);
  return offeredProviders(instances).filter(providerConnected).map(tileName);
}

/** "Connect an AI": a tile for each AI that can be signed in to (tap one and it installs and signs in, right there), and
 * a separate way to run a model on this computer that needs no account. */
export function AiStep({ choices, onLocal }: { choices: WizardChoices; onLocal: () => void }) {
  const instances = useStoreSelector((s) => s.instances, sameFields);
  const providers = offeredProviders(instances);
  const downloads = useDownloads();
  /** "More ways to connect" (open: the list, or the one AI a tile handed over to). */
  const [more, setMore] = useState<{ open: boolean; instanceId?: string }>({ open: false });
  const [late, setLate] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setLate(true), 6_000); return () => window.clearTimeout(timer); }, []);
  const chosen = choices.localModels.length;
  const ready = choices.localModels.filter((model) => downloads.get(model)?.status === "done").length;
  return (
    <>
      <h1 className={WIZ_TITLE}>{t("setupWizard.ai.title")}</h1>
      <p className={WIZ_SUB}>{t("setupWizard.ai.body")}</p>
      {providers.length > 0 ? (
        <div className="mt-7 grid w-full grid-cols-2 gap-3 sm:grid-cols-3" data-provider-grid="">
          {providers.map((instance) => <ProviderTile key={instance.instanceId} instance={instance} onSetup={(one: InstanceInfo) => setMore({ open: true, instanceId: one.instanceId })} />)}
        </div>
      ) : instances.length === 0 && !late ? (
        <div className="mt-9 grid w-full grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true" aria-label={t("setupWizard.ai.looking")}>
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="wiz-pulse h-[148px] rounded-[20px] bg-ink/[0.05]" style={{ animationDelay: `${index * 120}ms` }} />)}
        </div>
      ) : (
        <p className="mt-9 text-[15px] text-ink-secondary" role="status">{t("setupWizard.ai.none")}</p>
      )}
      <button type="button" data-ai-local="" onClick={onLocal} className={`${WIZ_CARD} mt-4 flex w-full items-center gap-4 px-5 py-4`}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[13px] bg-app/70 ring-1 ring-ink/[0.06]"><Cpu size={22} className="text-ink" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold tracking-[-0.01em] text-ink">{t("setupWizard.ai.local")}</span>
          <span className="block text-[13px] leading-[18px] text-ink-tertiary">
            {chosen ? t("setupWizard.ai.localChosen", { count: chosen, ready }) : t("setupWizard.ai.localHint")}
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
      </button>
      <QuietButton className="mt-4" data-ai-more="" onClick={() => setMore({ open: true })}>{t("setupWizard.ai.more")}</QuietButton>
      {more.open && <MoreWays first={more.instanceId} onClose={() => setMore({ open: false })} />}
    </>
  );
}
