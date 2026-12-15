import { useCloudFilesReady } from "@/lib/cloud-files";
import { FilesWindow } from "../files-window/FilesWindow";

export { changedLine, fileUrl, formatSize, previewKind, refusalText, uploadFile } from "./team-files-api";

export function TeamFilesPage() {
  const cloud = useCloudFilesReady();
  return <FilesWindow opened="team-files" cloud={cloud} />;
}
