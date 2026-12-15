import { Cloud, Folder, FolderOpen, Monitor, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { placeKey, TEAM_SCOPE_ALL, type FilesGroup, type FilesGroupId, type FilesPlace } from "./files-places";

const GROUP_LABEL: Record<FilesGroupId, LocaleKey> = {
  files: "files.title",
  team: "teamFiles.title",
  computers: "devicesPage.group.computers",
};

function placeLabel(place: FilesPlace, botName: (botId: string) => string): string {
  switch (place.kind) {
    case "shared": return t("files.shared.title");
    case "outputs": return t("files.outputs.title");
    case "team": return place.scope === TEAM_SCOPE_ALL ? t("teamFiles.scopeAll") : place.scope;
    case "computer": return t("remoteDesktop.title", { name: botName(place.botId) });
  }
}

const PLACE_ICON: Record<FilesPlace["kind"], LucideIcon> = { shared: Cloud, outputs: FolderOpen, team: Folder, computer: Monitor };

const LAYOUT = {
  responsive: {
    bar: "border-hairline/40 md:w-[220px] md:flex-col md:border-r md:px-2 md:py-4 max-md:items-center max-md:border-b max-md:py-2 max-md:pl-12 max-md:pr-3",
    group: "md:flex-col max-md:items-center",
    heading: "max-md:hidden",
    row: "md:w-full",
    label: "max-md:max-w-[160px]",
  },
  strip: { bar: "items-center border-b border-hairline/40 px-3 py-2", group: "items-center", heading: "hidden", row: "", label: "max-w-[160px]" },
} as const;

export function FilesSidebar({ groups, current, botName, compact, onSelect }: {
  groups: readonly FilesGroup[];
  current: FilesPlace;
  botName: (botId: string) => string;
  compact: boolean;
  onSelect: (place: FilesPlace) => void;
}) {
  const currentKey = placeKey(current);
  const layout = LAYOUT[compact ? "strip" : "responsive"];
  return (
    <aside aria-label={t("files.title")} data-files-sidebar=""
      className={cn("flex shrink-0 gap-4 overflow-auto bg-app", layout.bar)}>
      {groups.map((group) => (
        <div key={group.id} role="group" aria-label={t(GROUP_LABEL[group.id])} className={cn("flex shrink-0 gap-0.5", layout.group)}>
          <div aria-hidden="true" className={cn("px-2 pb-1 text-[13px] leading-[18px] text-ink-secondary", layout.heading)}>{t(GROUP_LABEL[group.id])}</div>
          {group.places.map((place) => {
            const key = placeKey(place), Icon = PLACE_ICON[place.kind], active = key === currentKey;
            const label = placeLabel(place, botName);
            return (
              <button key={key} type="button" data-files-place={key} aria-current={active ? "page" : undefined} title={label} onClick={() => onSelect(place)}
                className={cn("flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus", layout.row,
                  active ? "bg-raised" : "hover:bg-ink/[0.06]")}>
                <Icon size={16} aria-hidden="true" className={active ? "shrink-0 text-ink" : "shrink-0 text-ink-secondary"} />
                <span dir="auto" className={cn("min-w-0 flex-1 truncate text-[14px] leading-5 text-ink", layout.label)}>{label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
