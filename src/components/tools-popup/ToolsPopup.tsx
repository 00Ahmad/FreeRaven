import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import { popoverClosesOnKey } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

import { MENU_SHEET } from "../menu-recipe";
import { focusFirstTile, moveTileFocus, ToolTileGrid } from "./ToolTileGrid";
import { toolsPopupPosition } from "./tool-tiles";
import { useToolTileEntries, type ToolTileEntry } from "./use-tool-tiles";

const isRtl = (element: Element) => typeof getComputedStyle === "function" && getComputedStyle(element).direction === "rtl";

const escapes = (event: ReactKeyboardEvent) =>
  popoverClosesOnKey({ key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing });

type Placement = { left: number; top: number; below: boolean; rtl: boolean };

function usePlacement(anchorRef: RefObject<HTMLElement | null>, sheetRef: RefObject<HTMLElement | null>, tiles: number): Placement | null {
  const [placement, setPlacement] = useState<Placement | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current, sheet = sheetRef.current;
      if (!anchor || !sheet) return;
      const rtl = isRtl(anchor);
      const at = toolsPopupPosition(anchor.getBoundingClientRect(), { width: sheet.offsetWidth, height: sheet.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, rtl);
      setPlacement({ ...at, rtl });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef, sheetRef, tiles]);
  return placement;
}

export function ToolsPopup({ id, anchorRef, sheetRef, enterClass, onChoose, onEscape }: {
  id: string;
  anchorRef: RefObject<HTMLElement | null>;
  sheetRef: RefObject<HTMLDivElement | null>;
  enterClass: string;
  onChoose: (entry: ToolTileEntry) => void;
  onEscape: () => void;
}) {
  const entries = useToolTileEntries();
  const gridRef = useRef<HTMLDivElement>(null);
  const placement = usePlacement(anchorRef, sheetRef, entries.length);
  const placed = placement !== null;
  useEffect(() => { if (placed) focusFirstTile(gridRef.current); }, [placed]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={sheetRef}
      id={id}
      role="menu"
      aria-label={t("sidebar.tools")}
      data-tools-popup=""
      onKeyDown={(event) => {
        if (escapes(event)) {
          // The popup, not the sidebar or a dialog around it, owns this Escape: a portal's keys still bubble through its React parents.
          event.preventDefault();
          event.stopPropagation();
          onEscape();
          return;
        }
        if (gridRef.current) moveTileFocus(event, gridRef.current);
      }}
      style={{
        position: "fixed",
        left: placement?.left ?? 0,
        top: placement?.top ?? 0,
        maxHeight: "calc(100vh - 16px)",
        visibility: placed ? undefined : "hidden",
        transformOrigin: `${placement?.below === false ? "bottom" : "top"} ${placement?.rtl ? "right" : "left"}`,
      }}
      className={cn(MENU_SHEET, "z-[59] overflow-y-auto", enterClass)}
    >
      <ToolTileGrid entries={entries} gridRef={gridRef} onChoose={onChoose} />
    </div>,
    document.body,
  );
}
