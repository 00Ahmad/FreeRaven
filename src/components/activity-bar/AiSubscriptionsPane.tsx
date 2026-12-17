import { useMemo, useState } from "react";
import { BrainCircuit } from "lucide-react";

import { EngineSetup } from "../EngineSetup";
import { setupFor } from "../onboarding/ConnectAi";
import { ProviderTile, moreProviders, offeredProviders, providerConnected } from "../setup-wizard/ProviderTiles";
import { engineDisplayName } from "@/lib/engine-name";
import { t } from "@/lib/i18n";
import type { InstanceInfo } from "@/state/store";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { ExtensionHead, ExtensionsView, type ExtensionItem } from "./ExtensionsView";

function AiDetail({ item, instance, tile }: { item: ExtensionItem; instance: InstanceInfo; tile: boolean }) {
  const [manual, setManual] = useState(!tile);
  return (
    <article data-extension-article={item.id}>
      <ExtensionHead item={item} actions={null} />
      <div className="mt-6">
        {manual
          ? <EngineSetup instance={instance} {...setupFor(instance)} className="border-0 bg-inset" />
          : <div className="max-w-[280px]"><ProviderTile instance={instance} onSetup={() => setManual(true)} /></div>}
      </div>
    </article>
  );
}

/** The AIs a person signs in to, in the same library layout as MCP and CLI: a searchable list, and the picked AI's one-tap
 * install and sign-in (as the setup wizard does it) or its own setup beside it. */
export function AiSubscriptionsPane() {
  const instances = useStoreSelector((state) => state.instances, sameFields);
  const connected = instances.filter(providerConnected).length;
  const subtitle = connected === 0 ? t("extensions.ai.subtitle") : connected === 1 ? t("extensions.ai.connected.one") : t("extensions.ai.connected.many", { count: connected });
  const { items, byId, tiled } = useMemo(() => {
    const tiles = offeredProviders(instances);
    const all = [...tiles, ...moreProviders(instances)];
    const group = t("activityBar.ai");
    return {
      items: all.map((instance): ExtensionItem => ({
        id: instance.instanceId, name: engineDisplayName(instance), group, installed: providerConnected(instance),
        description: t("extensions.ai.signIn"), note: t("setupWizard.ai.connected"),
      })),
      byId: new Map(all.map((instance) => [instance.instanceId, instance])),
      tiled: new Set(tiles.map((instance) => instance.instanceId)),
    };
  }, [instances]);
  return (
    <ExtensionsView title={t("activityBar.ai")} subtitle={subtitle} searchLabel={t("setupWizard.ai.moreSearch")} emptyIcon={BrainCircuit}
      items={items} loading={instances.length === 0}
      detail={(item) => <AiDetail key={item.id} item={item} instance={byId.get(item.id)!} tile={tiled.has(item.id)} />} />
  );
}
