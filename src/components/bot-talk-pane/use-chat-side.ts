import { useCallback } from "react";

import { closeAppPreview, useAppPreview } from "@/lib/app-preview";
import { closeFilePreview, useFilePreview } from "@/lib/file-preview";
import { closeRoomPanel, useRoomPanel } from "@/lib/room-panel";
import { closeInbox, useInboxPanel } from "@/state/inbox";
import { useOptionalStoreRef } from "@/state/store-ref";
import { sameFields, useStoreSelector } from "@/state/store-select";

const STORE_PANES = [
  ["computerOpen", "toggleComputer"],
  ["settingsOpen", "toggleSettings"],
  ["inspectorOpen", "toggleInspector"],
  ["activityOpen", "toggleActivity"],
  ["notificationsOpen", "toggleNotifications"],
] as const;

export function useChatSide(): { taken: boolean; clear: () => void } {
  const store = useOptionalStoreRef();
  const open = useStoreSelector((s) => ({
    computerOpen: Boolean(s.computerOpen), settingsOpen: Boolean(s.settingsOpen), inspectorOpen: Boolean(s.inspectorOpen),
    activityOpen: Boolean(s.activityOpen), notificationsOpen: Boolean(s.notificationsOpen), forkPanel: Boolean(s.forkPanel),
  }), sameFields);
  const appPreview = useAppPreview() !== null;
  const filePreview = useFilePreview() !== null;
  const roomPanel = useRoomPanel() !== null;
  const inbox = useInboxPanel().open;
  const taken = STORE_PANES.some(([flag]) => open[flag]) || open.forkPanel || appPreview || filePreview || roomPanel || inbox;
  const clear = useCallback(() => {
    for (const [flag, type] of STORE_PANES) if (open[flag]) store?.dispatch({ type, open: false });
    if (open.forkPanel) store?.dispatch({ type: "closeForkPanel" });
    if (appPreview) closeAppPreview();
    if (filePreview) closeFilePreview();
    if (roomPanel) closeRoomPanel();
    if (inbox) closeInbox();
  }, [store, open, appPreview, filePreview, roomPanel, inbox]);
  return { taken, clear };
}
