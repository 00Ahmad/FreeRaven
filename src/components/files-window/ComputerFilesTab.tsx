import { useState } from "react";

import { useCloudFilesReady } from "@/lib/cloud-files";
import type { Bot } from "@/state/store";
import { FilesBrowser } from "./FilesBrowser";
import type { PlaceHeader } from "./FilesPlaceHeader";
import type { FilesPlace } from "./files-places";
import { useFilesGroups } from "./use-files-groups";

const header: PlaceHeader = (title, actions) => (
  <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 pb-1 pt-3">
    <h2 dir="auto" className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink" title={title}>{title}</h2>
    {actions && <div className="flex items-center gap-2">{actions}</div>}
  </div>
);

export function ComputerFilesTab({ bot }: { bot: Bot }) {
  const cloud = useCloudFilesReady();
  const groups = useFilesGroups(cloud, bot);
  const [wanted, setWanted] = useState<FilesPlace>({ kind: "computer", botId: bot.id });
  return <FilesBrowser groups={groups} wanted={wanted} onSelect={setWanted} header={header} compact computerBot={bot} suggest={null} />;
}
