import { useRef, type MouseEvent, type PointerEvent } from "react";

import type { Point } from "@/lib/team-canvas";

const THRESHOLD = 5;
interface Drag extends Point { id: number; moved: boolean }

export function useDragPan(panBy: (by: Point) => void) {
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const end = (event: PointerEvent<HTMLElement>) => {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    drag.current = null;
    if (!active.moved) return;
    swallowClick.current = true;
    window.setTimeout(() => { swallowClick.current = false; }, 0);
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest("[data-map-controls]")) return;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const active = drag.current;
      if (active?.id !== event.pointerId) return;
      if (event.buttons === 0) { drag.current = null; return; }
      const by = { x: event.clientX - active.x, y: event.clientY - active.y };
      if (!active.moved) {
        if (Math.hypot(by.x, by.y) < THRESHOLD) return;
        // Capture retargets the click to the canvas, so a plain click must never reach it.
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      drag.current = { id: active.id, x: event.clientX, y: event.clientY, moved: true };
      panBy(by);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
