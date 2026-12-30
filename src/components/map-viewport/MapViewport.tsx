import { createContext, useContext, useEffect, useRef, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { detailAt, keyAction, panBy, pinchView, revealBy, wheelView, zoomBy, type MapDetail, type Pinch } from "@/lib/map-viewport";
import type { Point, View } from "@/lib/team-canvas";
import type { MapViewer } from "./use-map-viewport";
import { Minimap, type MinimapContent } from "./Minimap";
import { ZoomControls } from "./ZoomControls";

const DRAG_FROM = 5;
const EDGE = 16;
const FOOTER = 70;
const DOTS = "radial-gradient(circle, color-mix(in srgb, var(--color-ink-secondary) 18%, transparent) 1px, transparent 1px)";

const DetailContext = createContext<MapDetail>("full");
/** How much a card on the map should show: below a readable zoom cards draw only what can still be read. */
export const useMapDetail = (): MapDetail => useContext(DetailContext);

/** Width a panel laid over the map takes from each side, mirrored for right-to-left text. */
export function coveredSides(region: HTMLElement): { left: number; right: number } {
  const panel = document.querySelector<HTMLElement>("[data-task-panel]");
  const width = panel && getComputedStyle(panel).position === "absolute" ? panel.offsetWidth : 0;
  return getComputedStyle(region).direction === "rtl" ? { left: width, right: 0 } : { left: 0, right: width };
}

const editable = (target: EventTarget): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select, [role=textbox], [role=combobox]"));

type DataAttributes = { [key: `data-${string}`]: string | boolean | undefined };
type Drag = { id: number; start: Point; from: View; moved: boolean };
type Gesture = { pointers: Map<number, Point>; drag: Drag | null; pinch: { from: Pinch; start: View; ids: [number, number] } | null };

export interface MapViewportProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  viewer: MapViewer;
  label: string;
  onFit: () => void;
  fitLabel: string;
  fitTitle?: string;
  /** Return true when the map takes this press for itself, such as dragging a card, so it does not pan. */
  claim?: (event: PointerEvent<HTMLDivElement>) => boolean;
  /** A second finger came down: whatever the map was dragging should stop. */
  onPinch?: () => void;
  /** While true the wheel neither pans nor zooms. */
  busy?: () => boolean;
  worldProps?: HTMLAttributes<HTMLDivElement> & DataAttributes;
  /** Shown at the bottom, before the zoom controls. */
  footer?: ReactNode;
  /** Drawn over the world, unscaled, such as a card being dragged. */
  overlay?: ReactNode;
  /** Height covered at the bottom by something drawn over the map, kept clear of the footer and zoom controls. */
  bottomInset?: number;
  minimap?: MinimapContent;
  children: ReactNode;
}

export function MapViewport({ viewer, label, onFit, fitLabel, fitTitle, claim, onPinch, busy, worldProps, footer, overlay, bottomInset = 0, minimap, className, children, ...region }: MapViewportProps & DataAttributes) {
  const gesture = useRef<Gesture>({ pointers: new Map(), drag: null, pinch: null });
  const swallowClick = useRef(false);
  const latest = useRef({ busy, viewer });
  latest.current = { busy, viewer };

  useEffect(() => {
    const element = viewer.region.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const { busy: isBusy, viewer: shown } = latest.current;
      if (isBusy?.()) return;
      const bounds = element.getBoundingClientRect();
      const next = wheelView(shown.current(), {
        deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, zoom: event.ctrlKey || event.metaKey,
        at: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      }, bounds.height);
      shown.move(next, { byHand: true, live: true });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [viewer.region]);

  const zoom = (factor: number) => {
    const { width, height } = viewer.size;
    viewer.move(zoomBy(viewer.current(), factor, { x: width / 2, y: height / 2 }), { byHand: true });
  };
  const local = (event: PointerEvent<HTMLDivElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };
  const endClick = () => {
    swallowClick.current = true;
    window.setTimeout(() => { swallowClick.current = false; }, 0);
  };
  const release = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const active = gesture.current;
    active.pointers.delete(event.pointerId);
    if (active.pinch && active.pinch.ids.includes(event.pointerId)) {
      active.pinch = null;
      viewer.settle();
      endClick();
      return;
    }
    const drag = active.drag;
    if (drag?.id !== event.pointerId) return;
    active.drag = null;
    if (!drag.moved) return;
    if (cancelled) viewer.move(drag.from);
    else viewer.settle();
    endClick();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    region.onPointerDown?.(event);
    const active = gesture.current;
    if ((event.target as Element).closest("[data-map-controls]")) return;
    if (event.pointerType === "touch" || active.pointers.size) active.pointers.set(event.pointerId, local(event));
    if (active.pointers.size === 2 && !active.pinch) {
      const [[firstId, a], [secondId, b]] = [...active.pointers];
      active.drag = null;
      active.pinch = { from: { a, b }, start: viewer.current(), ids: [firstId, secondId] };
      onPinch?.();
      return;
    }
    if (event.button !== 0 || !event.isPrimary || active.drag || claim?.(event)) return;
    active.drag = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, from: viewer.current(), moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    region.onPointerMove?.(event);
    const active = gesture.current;
    if (active.pointers.has(event.pointerId)) active.pointers.set(event.pointerId, local(event));
    if (active.pinch) {
      const [a, b] = active.pinch.ids.map((id) => active.pointers.get(id));
      if (a && b) viewer.move(pinchView(active.pinch.start, active.pinch.from, { a, b }), { byHand: true, live: true });
      return;
    }
    const drag = active.drag;
    if (drag?.id !== event.pointerId) return;
    if (event.buttons === 0) { active.drag = null; return; }
    const by = { x: event.clientX - drag.start.x, y: event.clientY - drag.start.y };
    if (!drag.moved) {
      if (Math.hypot(by.x, by.y) < DRAG_FROM) return;
      // Capturing before the threshold retargets a plain click to the map.
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.moved = true;
    }
    viewer.move(panBy(drag.from, by), { byHand: true, live: true });
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => { region.onPointerUp?.(event); release(event, false); };
  const onPointerCancel = (event: PointerEvent<HTMLDivElement>) => { region.onPointerCancel?.(event); release(event, true); };
  const onPointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    region.onPointerLeave?.(event);
    if (gesture.current.drag?.id === event.pointerId && !gesture.current.drag.moved) gesture.current.drag = null;
  };
  const onLostPointerCapture = (event: PointerEvent<HTMLDivElement>) => {
    region.onLostPointerCapture?.(event);
    if (gesture.current.drag?.id === event.pointerId) release(event, false);
  };
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (swallowClick.current) {
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    region.onClickCapture?.(event);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    region.onKeyDown?.(event);
    const drag = gesture.current.drag;
    if (event.key === "Escape" && drag?.moved) {
      gesture.current.drag = null;
      viewer.move(drag.from);
      return;
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || editable(event.target)) return;
    const action = keyAction(event.key);
    if (!action) return;
    event.preventDefault();
    if ("pan" in action) viewer.move(panBy(viewer.current(), action.pan), { byHand: true });
    else if ("zoom" in action) zoom(action.zoom);
    else onFit();
  };
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    region.onFocus?.(event);
    const target = event.target;
    if (!viewer.world.current?.contains(target) || !target.matches(":focus-visible")) return;
    const bounds = event.currentTarget.getBoundingClientRect(), box = target.getBoundingClientRect();
    const covered = coveredSides(event.currentTarget);
    const by = revealBy(
      { x: box.left - bounds.left, y: box.top - bounds.top, width: box.width, height: box.height },
      { x: covered.left + EDGE, y: EDGE, width: bounds.width - covered.left - covered.right - EDGE * 2, height: bounds.height - EDGE - FOOTER },
    );
    if (by.x || by.y) viewer.move(panBy(viewer.current(), by));
  };

  return (
    <div {...region} ref={viewer.region} role="region" aria-label={label} tabIndex={0} data-map-viewport
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave} onLostPointerCapture={onLostPointerCapture} onClickCapture={onClickCapture} onKeyDown={onKeyDown} onFocus={onFocus}
      className={cn("relative isolate min-h-0 flex-1 touch-none select-none overflow-clip focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus", className)}
      style={{ ...region.style, backgroundImage: DOTS }}>
      <DetailContext value={detailAt(viewer.view.scale)}>
        <div {...worldProps} ref={viewer.world} data-map-detail={detailAt(viewer.view.scale)} className={cn("absolute left-0 top-0 origin-top-left", worldProps?.className)}>
          {children}
        </div>
      </DetailContext>
      {overlay}
      <div className="pointer-events-none absolute inset-x-4 z-10 flex items-end justify-between gap-3" style={{ bottom: 16 + bottomInset }}>
        {footer ?? <span />}
        <div className="flex shrink-0 items-end gap-2">
          {minimap && <Minimap viewer={viewer} {...minimap} />}
          <ZoomControls viewer={viewer} onZoom={zoom} onFit={onFit} fitLabel={fitLabel} fitTitle={fitTitle} />
        </div>
      </div>
    </div>
  );
}
