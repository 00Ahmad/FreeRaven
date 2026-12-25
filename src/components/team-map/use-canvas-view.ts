import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { zoomAt, type CardBox, type Point, type Tile, type View } from "@/lib/team-canvas";
import { readableFit, type Size } from "@/lib/team-canvas-pack";

const MIN_SCALE = 0.3, MAX_SCALE = 1.5;
const clampScale = (scale: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));

interface CanvasContent {
  tiles: Tile[];
  /** Height covered at the bottom: fitting keeps the departments above it. */
  bottomInset: number;
  /** What the view was fitted to; another value fits again. */
  fitKey: string;
  /** How the departments are packed; another value fits again unless the person moved the view. */
  packKey: string;
  /** The card kept in the middle when the canvas is resized, even over a view nobody moved. */
  centered?: CardBox;
  /** The card kept in the middle only once the person has moved the view. */
  followed?: CardBox;
}

/** Pan, zoom and fit. `onSize` hears the size to lay departments out for, which stays as it was under a moved view. A view the person moved is never thrown away by a resize; one they left alone stays fitted. */
export function useCanvasView(viewport: RefObject<HTMLDivElement | null>, content: CanvasContent, busy: () => boolean, onSize: (size: Size) => void) {
  const [view, setView] = useState<View>({ x: 40, y: 40, scale: 1 });
  const [measured, setMeasured] = useState(false);
  const touched = useRef(false);
  const current = useRef({ view, content, busy });
  current.current = { view, content, busy };

  const fit = useCallback(() => {
    const bounds = viewport.current?.getBoundingClientRect();
    if (!bounds) return;
    touched.current = false;
    onSize({ width: bounds.width, height: bounds.height });
    const { tiles, bottomInset } = current.current.content;
    setView(readableFit(tiles, bounds.width, Math.max(200, bounds.height - bottomInset)));
  }, [onSize, viewport]);
  const centerOn = useCallback((card: CardBox) => {
    const bounds = viewport.current?.getBoundingClientRect();
    if (bounds) setView(({ scale }) => ({ x: bounds.width / 2 - (card.x + card.width / 2) * scale, y: bounds.height / 2 - (card.y + card.height / 2) * scale, scale }));
  }, [viewport]);
  const moveView = useCallback((next: View) => { touched.current = true; setView(next); }, []);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const first = element.getBoundingClientRect();
    let previous = { width: first.width, height: first.height };
    const measure = () => { if (!touched.current) onSize(previous); setMeasured(previous.width > 0 && previous.height > 0); };
    measure();
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      if (width === previous.width && height === previous.height) return;
      const grown = { x: (width - previous.width) / 2, y: (height - previous.height) / 2 };
      const unseen = !previous.width || !previous.height;
      previous = { width, height };
      measure();
      const { centered, followed } = current.current.content;
      const card = centered ?? (touched.current ? followed : undefined);
      if (unseen || (!touched.current && !centered)) fit();
      else if (card) centerOn(card);
      else setView((shown) => ({ ...shown, x: shown.x + grown.x, y: shown.y + grown.y }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [centerOn, fit, onSize, viewport]);

  useLayoutEffect(() => {
    if (touched.current) return;
    const { centered } = current.current.content;
    if (centered) centerOn(centered);
    else fit();
  }, [centerOn, content.packKey, fit]);
  useLayoutEffect(() => { fit(); }, [fit, content.fitKey, measured]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (current.current.busy()) return;
      const shown = current.current.view;
      const bounds = element.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        moveView(zoomAt(shown, clampScale(shown.scale * Math.exp(-event.deltaY * 0.006)), { x: event.clientX - bounds.left, y: event.clientY - bounds.top }));
      } else {
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1;
        moveView({ ...shown, x: shown.x - event.deltaX * unit, y: shown.y - event.deltaY * unit });
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [moveView, viewport]);

  const zoom = (factor: number) => {
    const bounds = viewport.current?.getBoundingClientRect();
    if (bounds) moveView(zoomAt(view, clampScale(view.scale * factor), { x: bounds.width / 2, y: bounds.height / 2 }));
  };
  const toWorld = (clientX: number, clientY: number): Point => {
    const bounds = viewport.current?.getBoundingClientRect();
    return { x: (clientX - (bounds?.left ?? 0) - view.x) / view.scale, y: (clientY - (bounds?.top ?? 0) - view.y) / view.scale };
  };
  return { view, fit, zoom, moveView, toWorld };
}
