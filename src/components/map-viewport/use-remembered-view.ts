import { useCallback, useEffect, useMemo, useRef } from "react";

import { overlaps, shownRect, type Box } from "@/lib/map-viewport";
import { rememberedView, rememberView } from "@/lib/office/map-view-memory";
import type { MapViewer } from "./use-map-viewport";

/** Keeps the view a person moved to under `key`. `restore` moves back to it when some of `content` would be on screen and says whether it did; `forget` drops it, for when they fit the map again. */
export function useRememberedView(viewer: MapViewer, key: string, content: () => readonly Box[]) {
  const latest = useRef({ viewer, key, content });
  latest.current = { viewer, key, content };
  const seen = viewer.size.width > 0 && viewer.size.height > 0;

  useEffect(() => {
    const { viewer: shown, key: name } = latest.current;
    if (seen && shown.movedByHand()) rememberView(name, shown.current());
  }, [viewer.view, seen]);

  const restore = useCallback(() => {
    const { viewer: shown, key: name, content: boxes } = latest.current;
    const view = rememberedView(name);
    if (!view || !shown.size.width || !shown.size.height) return false;
    const screen = shownRect(view, shown.size);
    if (!boxes().some((box) => overlaps(box, screen))) return false;
    shown.move(view, { byHand: true });
    return true;
  }, []);
  const forget = useCallback(() => rememberView(latest.current.key, null), []);
  return useMemo(() => ({ restore, forget }), [restore, forget]);
}
