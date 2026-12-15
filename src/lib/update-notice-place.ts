import type { UpdaterState } from "./updater";

export type UpdateNoticePlace = "inbox" | "corner" | null;

export function updateNoticePlace(status: UpdaterState["status"] | undefined, where: { inbox: boolean; sidebarIndicator: boolean }): UpdateNoticePlace {
  if (!status || status === "idle" || status === "checking" || status === "downloading" || status === "preparing") return null;
  if (!where.sidebarIndicator) return "corner";
  if (status === "downloaded" && where.inbox) return "inbox";
  if (status === "downloaded" || status === "installing") return null;
  return "corner";
}
