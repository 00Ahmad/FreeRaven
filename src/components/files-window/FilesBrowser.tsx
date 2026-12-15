import type { ReactNode } from "react";

import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { ComputerFilesPane } from "../ComputerFilesPane";
import { TeamFilesPlace } from "../team-files/TeamFilesPlace";
import { CloudFilesPlace, type CloudSuggest } from "./CloudFilesPlace";
import type { PlaceHeader } from "./FilesPlaceHeader";
import { FilesSidebar } from "./FilesSidebar";
import { placeToShow, type FilesGroup, type FilesPlace } from "./files-places";

export function FilesBrowser({ groups, wanted, onSelect, header, compact, computerBot, suggest }: {
  groups: readonly FilesGroup[];
  wanted: FilesPlace;
  onSelect: (place: FilesPlace) => void;
  header: PlaceHeader;
  compact: boolean;
  computerBot: Bot | undefined;
  suggest: CloudSuggest | null;
}) {
  const place = placeToShow(groups, wanted);
  const alone = groups.flatMap((group) => group.places).length <= 1;
  const shownHeader: PlaceHeader = compact && alone ? () => null : header;
  const botName = (botId: string) => (computerBot?.id === botId ? computerBot.name : "");
  return (
    <div className={compact ? "flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-1 max-md:flex-col"}>
      {place && !alone && <FilesSidebar groups={groups} current={place} botName={botName} compact={compact} onSelect={onSelect} />}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {place ? <PlaceView place={place} header={shownHeader} computerBot={computerBot} suggest={suggest} /> : header(t("files.title"))}
      </div>
    </div>
  );
}

function PlaceView({ place, header, computerBot, suggest }: { place: FilesPlace; header: PlaceHeader; computerBot: Bot | undefined; suggest: CloudSuggest | null }): ReactNode {
  switch (place.kind) {
    case "shared": case "outputs": return <CloudFilesPlace section={place.kind} header={header} suggest={suggest} />;
    case "team": return <TeamFilesPlace key={place.scope} scope={place.scope} header={header} />;
    case "computer": return computerBot ? <>
      {header(t("remoteDesktop.title", { name: computerBot.name }))}
      <ComputerFilesPane bot={computerBot} />
    </> : null;
  }
}
