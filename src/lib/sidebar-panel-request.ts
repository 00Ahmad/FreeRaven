import { useEffect, useRef } from "react";

export type SidebarPanel = "archived" | "new-chat";

const listeners = new Set<(panel: SidebarPanel) => void>();

export function requestSidebarPanel(panel: SidebarPanel): void {
  for (const listener of listeners) listener(panel);
}

export function useSidebarPanelRequests(open: (panel: SidebarPanel) => void): void {
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => {
    const listener = (panel: SidebarPanel) => latest.current(panel);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
}
