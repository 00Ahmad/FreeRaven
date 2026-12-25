import { useEffect } from "react";

import { popoverClosesOnKey } from "@/hooks/use-popover-dismiss";

const ABOVE = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], dialog[open], details[open] > .popover-surface';
const GONE = "[hidden], [inert], [aria-hidden='true']";

const somethingAbove = (): boolean => [...document.querySelectorAll(ABOVE)].some((node) => !node.closest(GONE));

export function usePanelEscape(close: () => void): void {
  useEffect(() => {
    let taken = false;
    const look = (event: KeyboardEvent) => { if (event.key === "Escape") taken = somethingAbove(); };
    const onKey = (event: KeyboardEvent) => {
      if (taken || !popoverClosesOnKey(event)) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", look, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", look, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);
}
