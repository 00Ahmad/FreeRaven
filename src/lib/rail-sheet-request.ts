import { useEffect, useRef } from "react";
import type { RailSheet } from "../../electron/chrome-rail.mjs";

/** On the rail's own page: the Server menu's "Open settings for {place}" or "Add a place for your bots", as main asks for them. */
export function useRailSheetRequests(open: (sheet: RailSheet) => void): void {
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => window.ogb?.rail?.onOpenSheet?.((sheet) => latest.current(sheet)), []);
}
