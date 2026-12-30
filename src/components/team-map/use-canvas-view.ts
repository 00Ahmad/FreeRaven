import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { panBy, type Size } from "@/lib/map-viewport";
import type { CardBox, Tile } from "@/lib/team-canvas";
import { fitDepartments } from "@/lib/team-canvas-pack";
import { useMapViewport } from "../map-viewport/use-map-viewport";
import { useRememberedView } from "../map-viewport/use-remembered-view";

interface CanvasContent {
  tiles: Tile[];
  /** Height covered at the bottom: fitting keeps the departments above it. */
  bottomInset: number;
  /** What the view was fitted to; another value fits again. */
  fitKey: string;
  /** Where the view a person moves to is kept, so coming back shows it again instead of fitting. */
  memoryKey: string;
  /** How the departments are packed; another value fits again unless the person moved the view. */
  packKey: string;
  /** The card kept in the middle when the canvas is resized, even over a view nobody moved. */
  centered?: CardBox;
  /** The card kept in the middle only once the person has moved the view. */
  followed?: CardBox;
}

/** Fit and resizing for the team map. `onSize` hears the size to lay departments out for, which stays as it was under a moved view. A view the person moved is never thrown away by a resize; one they left alone stays fitted. */
export function useCanvasView(content: CanvasContent, onSize: (size: Size) => void) {
  const [measured, setMeasured] = useState(false);
  const latest = useRef({ content, onSize });
  latest.current = { content, onSize };
  const shown = useRef<ReturnType<typeof useMapViewport> | null>(null);

  const fit = useCallback(() => {
    const viewer = shown.current, bounds = viewer?.region.current?.getBoundingClientRect();
    if (!viewer || !bounds?.width || !bounds.height) return;
    latest.current.onSize({ width: bounds.width, height: bounds.height });
    const { tiles, bottomInset } = latest.current.content;
    viewer.move(fitDepartments(tiles, bounds.width, Math.max(200, bounds.height - bottomInset)), { byHand: false });
  }, []);
  const centerOn = useCallback((card: CardBox) => {
    const viewer = shown.current, bounds = viewer?.region.current?.getBoundingClientRect();
    if (!viewer || !bounds) return;
    const { scale } = viewer.current();
    viewer.move({ x: bounds.width / 2 - (card.x + card.width / 2) * scale, y: bounds.height / 2 - (card.y + card.height / 2) * scale, scale });
  }, []);

  const viewer = useMapViewport({ x: 40, y: 40, scale: 1 }, (size, previous) => {
    const touched = shown.current?.movedByHand() ?? false;
    if (!touched) latest.current.onSize(size);
    setMeasured(size.width > 0 && size.height > 0);
    if (!previous.width || !previous.height) return;
    const { centered, followed } = latest.current.content;
    const card = centered ?? (touched ? followed : undefined);
    if (!touched && !centered) fit();
    else if (card) centerOn(card);
    else if (shown.current) shown.current.move(panBy(shown.current.current(), { x: (size.width - previous.width) / 2, y: (size.height - previous.height) / 2 }));
  });
  shown.current = viewer;
  const remembered = useRememberedView(viewer, content.memoryKey, () => latest.current.content.tiles);
  const fitOrRestore = useCallback(() => {
    const bounds = shown.current?.region.current?.getBoundingClientRect();
    if (bounds?.width && bounds.height && remembered.restore()) latest.current.onSize({ width: bounds.width, height: bounds.height });
    else fit();
  }, [fit, remembered]);
  const fitAgain = useCallback(() => { remembered.forget(); fit(); }, [fit, remembered]);

  useLayoutEffect(() => {
    if (shown.current?.movedByHand()) return;
    const { centered } = latest.current.content;
    if (centered) centerOn(centered);
    else fit();
  }, [centerOn, content.packKey, fit]);
  useLayoutEffect(() => { fitOrRestore(); }, [fitOrRestore, content.fitKey, measured]);

  return { viewer, fit: fitAgain };
}
