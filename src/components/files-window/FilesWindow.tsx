import { useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { ToolPage } from "../ToolPageShell";
import type { CloudSuggest } from "./CloudFilesPlace";
import { FilesBrowser } from "./FilesBrowser";
import { FilesPlaceHeader, type PlaceHeader } from "./FilesPlaceHeader";
import { TEAM_SCOPE_ALL, type FilesPlace } from "./files-places";
import { useFilesGroups } from "./use-files-groups";

export type FilesOpened = "files" | "team-files";

const OPENED_PLACE: Record<FilesOpened, FilesPlace> = { files: { kind: "shared" }, "team-files": { kind: "team", scope: TEAM_SCOPE_ALL } };

export function FilesWindow({ opened, cloud }: { opened: FilesOpened; cloud: boolean }) {
  const { bots, selectedId, filesSuggest } = useStoreSelector((s) => ({ bots: s.bots, selectedId: s.selectedId, filesSuggest: s.filesSuggest }), sameFields);
  const computerBot = bots.find((bot) => bot.id === selectedId);
  const groups = useFilesGroups(cloud, computerBot);
  const [wanted, setWanted] = useState<FilesPlace>(OPENED_PLACE[opened]);
  useEffect(() => { if (filesSuggest) setWanted({ kind: "shared" }); }, [filesSuggest]);
  const asked = useRef<readonly string[] | null>(null);
  const suggest: CloudSuggest | null = filesSuggest && filesSuggest !== asked.current
    ? { folders: filesSuggest, onAsked: () => { asked.current = filesSuggest; } }
    : null;

  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  const header: PlaceHeader = (title, actions) => <FilesPlaceHeader title={title} actions={actions} backRef={back} />;

  return (
    <ToolPage label={t("files.title")}>
      <FilesBrowser groups={groups} wanted={wanted} onSelect={setWanted} header={header} compact={false} computerBot={computerBot} suggest={suggest} />
    </ToolPage>
  );
}
