import { zoomAt, type Point, type View } from "./team-canvas";

export interface Size { width: number; height: number }
export interface Box extends Point, Size {}
export type MapDetail = "full" | "simple";

export const MIN_SCALE = 0.15;
export const MAX_SCALE = 1.5;
export const SIMPLE_BELOW = 0.6;
export const ZOOM_STEP = 1.2;
export const PAN_STEP = 60;
export const CULL_FROM = 80;
const WHEEL_ZOOM = 0.006;
const LINE_HEIGHT = 16;

export const clampScale = (scale: number): number => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));

export const zoomBy = (view: View, factor: number, point: Point): View => zoomAt(view, clampScale(view.scale * factor), point);

export const panBy = (view: View, by: Point): View => ({ ...view, x: view.x + by.x, y: view.y + by.y });

const PAN: Record<string, Point> = {
  ArrowLeft: { x: PAN_STEP, y: 0 }, ArrowRight: { x: -PAN_STEP, y: 0 }, ArrowUp: { x: 0, y: PAN_STEP }, ArrowDown: { x: 0, y: -PAN_STEP },
};
export const panForKey = (key: string): Point | undefined => Object.hasOwn(PAN, key) ? PAN[key] : undefined;

export type KeyAction = { pan: Point } | { zoom: number } | { fit: true };

export function keyAction(key: string): KeyAction | undefined {
  const pan = panForKey(key);
  if (pan) return { pan };
  if (key === "+" || key === "=") return { zoom: ZOOM_STEP };
  if (key === "-") return { zoom: 1 / ZOOM_STEP };
  if (key === "0") return { fit: true };
  return undefined;
}

export interface Wheel { deltaX: number; deltaY: number; deltaMode: number; zoom: boolean; at: Point }

/** Ctrl or ⌘ with the wheel is how browsers report a trackpad pinch, so it zooms at the pointer; a plain wheel pans. */
export function wheelView(view: View, wheel: Wheel, height: number): View {
  if (wheel.zoom) return zoomBy(view, Math.exp(-wheel.deltaY * WHEEL_ZOOM), wheel.at);
  const unit = wheel.deltaMode === 1 ? LINE_HEIGHT : wheel.deltaMode === 2 ? height : 1;
  return panBy(view, { x: -wheel.deltaX * unit, y: -wheel.deltaY * unit });
}

export interface Pinch { a: Point; b: Point }
const middle = ({ a, b }: Pinch): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spread = ({ a, b }: Pinch): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

export function pinchView(start: View, from: Pinch, to: Pinch): View {
  const before = middle(from), after = middle(to);
  const zoomed = zoomAt(start, clampScale(start.scale * spread(to) / spread(from)), before);
  return panBy(zoomed, { x: after.x - before.x, y: after.y - before.y });
}

export const detailAt = (scale: number): MapDetail => (scale < SIMPLE_BELOW ? "simple" : "full");

export const worldTransform = (view: View): string => `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;

/** The part of the world on screen, grown by `pad` screen widths and heights on every side. */
export function shownRect(view: View, size: Size, pad = 0): Box {
  const width = size.width / view.scale, height = size.height / view.scale;
  return { x: -view.x / view.scale - width * pad, y: -view.y / view.scale - height * pad, width: width * (1 + pad * 2), height: height * (1 + pad * 2) };
}

export const overlaps = (box: Box, rect: Box): boolean =>
  box.x < rect.x + rect.width && box.x + box.width > rect.x && box.y < rect.y + rect.height && box.y + box.height > rect.y;

const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Whether a view moved live since `drawn` was rendered needs the cards drawn again: it left the area drawn around `drawn` or crossed the simple-card scale. */
export const needsDrawing = (drawn: View, live: View, size: Size): boolean =>
  detailAt(drawn.scale) !== detailAt(live.scale) || !contains(shownRect(drawn, size, 1), shownRect(live, size));

/** Ids of the boxes to draw: all of them on a small map, else those near the screen and any that must stay, such as the focused one. */
export function drawnIds(boxes: ReadonlyMap<string, Box>, view: View, size: Size, keep: ReadonlySet<string> = new Set()): ReadonlySet<string> | null {
  if (boxes.size < CULL_FROM || !size.width || !size.height) return null;
  const near = shownRect(view, size, 1);
  return new Set([...boxes].flatMap(([id, box]) => (overlaps(box, near) || keep.has(id) ? [id] : [])));
}

/** How far to move so `target` sits inside `room`, both in screen pixels. */
export function revealBy(target: Box, room: Box): Point {
  const along = (start: number, length: number, from: number, to: number) =>
    start < from ? from - start : start + length > to ? Math.max(from - start, to - start - length) : 0;
  return { x: along(target.x, target.width, room.x, room.x + room.width), y: along(target.y, target.height, room.y, room.y + room.height) };
}

export interface MinimapLayout {
  /** The part of the world the minimap shows: every box, with a margin. */
  bounds: Box;
  /** Minimap pixels per world pixel. */
  scale: number;
  width: number;
  height: number;
}

/** Fits every box into a minimap no larger than `room`, keeping the world's proportions. */
export function minimapLayout(boxes: readonly Box[], room: Size, margin = 24): MinimapLayout | null {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.x)) - margin, top = Math.min(...boxes.map((box) => box.y)) - margin;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + margin, bottom = Math.max(...boxes.map((box) => box.y + box.height)) + margin;
  const bounds = { x: left, y: top, width: right - left, height: bottom - top };
  const scale = Math.min(room.width / bounds.width, room.height / bounds.height);
  return { bounds, scale, width: Math.round(bounds.width * scale), height: Math.round(bounds.height * scale) };
}

/** The view, at the same zoom, with the world point `at` in the middle of the screen. */
export const centredOn = (view: View, at: Point, size: Size): View =>
  ({ scale: view.scale, x: size.width / 2 - at.x * view.scale, y: size.height / 2 - at.y * view.scale });
