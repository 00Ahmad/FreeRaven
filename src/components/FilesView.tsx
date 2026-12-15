import { FilesWindow } from "./files-window/FilesWindow";

export { failureText, folderSize, folderStatus, refusalText } from "./files-window/cloud-files-text";

export function FilesView() {
  return <FilesWindow opened="files" cloud />;
}
