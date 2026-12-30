import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

import { needsDrawing, worldTransform, type Size } from "@/lib/map-viewport";
import type { Point, View } from "@/lib/team-canvas";

const DOT_GAP = 24;
const SETTLE_MS = 150;
const UNSEEN: Size = { width: 0, height: 0 };

export interface MoveOptions {
  /** True when the person moved the view, so refits that only follow the window leave it alone; false when it was fitted again. */
  byHand?: boolean;
  /** Part of a gesture still going: the cards are drawn again only when they must be, and once it settles. */
  live?: boolean;
}

export interface MapViewer {
  region: RefObject<HTMLDivElement | null>;
  world: RefObject<HTMLDivElement | null>;
  /** The view the cards were last drawn for: what culling and the card detail read. */
  view: View;
  size: Size;
  current: () => View;
  movedByHand: () => boolean;
  move: (next: View, options?: MoveOptions) => void;
  settle: () => void;
  /** Reads the map's size again, for layout changes a ResizeObserver may report late, such as a panel opening. */
  measure: () => void;
  toWorld: (clientX: number, clientY: number) => Point;
  subscribe: (listener: () => void) => () => void;
}

/** The view of a pannable, zoomable map. Moves write the world's transform straight to the page, so a drag or a pinch does not render the map again. */
export function useMapViewport(initial: View, onResize?: (size: Size, previous: Size) => void): MapViewer {
  const region = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const live = useRef(initial);
  const byHand = useRef(false);
  const listeners = useRef(new Set<() => void>());
  const settleTimer = useRef<number | undefined>(undefined);
  const [view, setView] = useState(initial);
  const [size, setSize] = useState<Size>(UNSEEN);
  const drawn = useRef({ view, size });
  drawn.current = { view, size };
  const resized = useRef(onResize);
  resized.current = onResize;
  const measured = useRef(() => {});

  const paint = useCallback(() => {
    const shown = live.current;
    if (world.current) world.current.style.transform = worldTransform(shown);
    if (region.current) {
      region.current.style.backgroundSize = `${DOT_GAP * shown.scale}px ${DOT_GAP * shown.scale}px`;
      region.current.style.backgroundPosition = `${shown.x}px ${shown.y}px`;
    }
    for (const listener of listeners.current) listener();
  }, []);

  const settle = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = undefined;
    setView(live.current);
  }, []);

  const move = useCallback((next: View, { byHand: hand, live: going = false }: MoveOptions = {}) => {
    if (hand !== undefined) byHand.current = hand;
    live.current = next;
    paint();
    if (!going) { settle(); return; }
    if (needsDrawing(drawn.current.view, next, drawn.current.size)) setView(next);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(settle, SETTLE_MS);
  }, [paint, settle]);

  useLayoutEffect(paint);
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  useLayoutEffect(() => {
    const element = region.current;
    if (!element) return;
    let previous = UNSEEN;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width === previous.width && height === previous.height) return;
      const was = previous;
      previous = { width, height };
      setSize(previous);
      resized.current?.(previous, was);
    };
    measured.current = measure;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { observer.disconnect(); measured.current = () => {}; };
  }, []);
  const measure = useCallback(() => measured.current(), []);

  const current = useCallback(() => live.current, []);
  const movedByHand = useCallback(() => byHand.current, []);
  const toWorld = useCallback((clientX: number, clientY: number): Point => {
    const bounds = region.current?.getBoundingClientRect(), shown = live.current;
    return { x: (clientX - (bounds?.left ?? 0) - shown.x) / shown.scale, y: (clientY - (bounds?.top ?? 0) - shown.y) / shown.scale };
  }, []);
  const subscribe = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);

  return useMemo(() => ({ region, world, view, size, current, movedByHand, move, settle, measure, toWorld, subscribe }),
    [view, size, current, movedByHand, move, settle, measure, toWorld, subscribe]);
}
