import { ArrowUpRight, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useStoreActions, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { EngineGroupLabel } from "@/components/EngineGroupLabel";
import { EngineSetup, installCommandFor } from "@/components/EngineSetup";
import { InstanceProviderMark } from "@/components/ProviderIcons";
import { WindowDragStrip } from "@/components/DesktopCapabilities";
import { splitEngineRail } from "@/lib/engine-rail";
import { t } from "@/lib/i18n";
import { productName } from "../lib/brand";
import { openKeySettings } from "./keys/key-focus";
import { AI_CARD, ConnectAiHeading } from "./onboarding/connect-ai-look";
import { SETUP_BUTTON, SetupColumn, SetupMark } from "./onboarding/setup-look";
import { cn } from "@/lib/cn";

export function NoEngines() {
  const instances = useStoreSelector((state) => state.instances);
  const dispatch = useStoreDispatch();
  const { refreshInstances } = useStoreActions();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const [rechecking, setRechecking] = useState(false);
  const recheck = async () => {
    setRechecking(true);
    try {
      await refreshInstances();
    } finally {
      setRechecking(false);
    }
  };

  if (remoteClient) {
    return (
      <main className="relative flex h-full min-w-0 flex-1 items-center justify-center bg-app px-6">
        <WindowDragStrip />
        <SetupColumn>
          <ConnectAiHeading title={t("noEngines.remote.title")} subtitle={t("noEngines.remote.body", { app: productName() })} />
          <button onClick={() => void recheck()} disabled={rechecking} className={cn(SETUP_BUTTON, "mt-6")}>
            {t(rechecking ? "common.checking" : "common.checkAgain")}
          </button>
        </SetupColumn>
      </main>
    );
  }

  const engines = instances
    .filter((i) => i.install)
    .sort((a, b) => {
      const aCmd = installCommandFor(a.install) ? 0 : 1;
      const bCmd = installCommandFor(b.install) ? 0 : 1;
      return aCmd - bCmd;
    });

  return (
    <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-app">
      <WindowDragStrip />
      <div className="mx-auto w-full max-w-[608px] px-6 py-12">
        <div className="mb-6 flex justify-center"><SetupMark /></div>
        <ConnectAiHeading title={t("noEngines.title")} subtitle={t("noEngines.intro", { app: productName() })} />

        <div className="mt-6 flex flex-col gap-2.5">
          {(() => {
            const { subscription, api, custom } = splitEngineRail(engines);
            const card = (instance: (typeof engines)[number]) => (
              <div key={instance.instanceId} className={AI_CARD}>
                <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
                  <InstanceProviderMark instance={instance} size={16} />
                  {instance.displayName}
                </div>
                <EngineSetup
                  instance={instance}
                  intent={instance.access === "custom" ? "inject" : "cloud"}
                  className="mt-0.5"
                />
              </div>
            );
            return (
              <>
                {subscription.length > 0 && <EngineGroupLabel className="px-1">{t("engines.cloud")}</EngineGroupLabel>}
                {subscription.map(card)}
                {api.length > 0 && window.ogb?.remoteClient?.active !== true && (
                  <button
                    type="button"
                    data-no-engines-api-keys
                    onClick={() => dispatch(openKeySettings())}
                    className={cn(AI_CARD, "flex items-center gap-3 hover:bg-control/40")}
                  >
                    <KeyRound size={16} className="shrink-0 text-ink-secondary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium text-ink">{t("cloudSignIn.apiKey")}</span>
                      <span className="block text-[12px] text-ink-secondary">{t("cloudSignIn.apiKeyHint")}</span>
                    </span>
                    <ArrowUpRight size={14} className="shrink-0 text-ink-secondary" />
                  </button>
                )}
                {custom.length > 0 && <EngineGroupLabel className="px-1 pt-1">{t("engines.local")}</EngineGroupLabel>}
                {custom.map(card)}
              </>
            );
          })()}
        </div>

        <button
          onClick={recheck}
          disabled={rechecking}
          className="mx-auto mt-6 flex items-center gap-2 rounded-lg bg-raised px-3 py-2 text-[13px] text-ink hover:bg-raised-hover disabled:opacity-60"
        >
          {rechecking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {rechecking ? t("common.checking") : t("common.checkAgain")}
        </button>
      </div>
    </main>
  );
}
