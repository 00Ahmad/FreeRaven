import { useLayoutEffect, useRef, type RefObject } from "react";

export function usePanelFocus(panel: RefObject<HTMLElement | null>, rowId: string): void {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = panel.current;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !element?.contains(active)) opener.current = active;
    element?.focus({ preventScroll: true });
  }, [panel, rowId]);
  useLayoutEffect(() => {
    const element = panel.current;
    return () => {
      if (element?.contains(document.activeElement) && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, [panel]);
}
