import { fitTeams, zoomAt, type Point, type View } from "../team-canvas";
import type { MapFrame } from "./project-map-layout";

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 1.5;
const EDGE = 40;
const FOOTER = 58;
const PAN_STEP = 60;

interface Size { width: number; height: number }
interface Box extends Point, Size {}

export function fitMap(frames: readonly MapFrame[], size: Size): View {
  const view = fitTeams([...frames], size.width, size.height - FOOTER);
  const start = (at: number, length: number, room: number) => length * view.scale > room - EDGE ? EDGE / 2 : at;
  const width = Math.max(0, ...frames.map((frame) => frame.x + frame.width));
  const height = Math.max(0, ...frames.map((frame) => frame.y + frame.height));
  return { scale: view.scale, x: start(view.x, width, size.width), y: start(view.y, height, size.height - FOOTER) };
}

export const zoomBy = (view: View, factor: number, point: Point): View =>
  zoomAt(view, Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.scale * factor)), point);

const PAN: Record<string, Point> = {
  ArrowLeft: { x: PAN_STEP, y: 0 }, ArrowRight: { x: -PAN_STEP, y: 0 }, ArrowUp: { x: 0, y: PAN_STEP }, ArrowDown: { x: 0, y: -PAN_STEP },
};
export const panForKey = (key: string): Point | undefined => Object.hasOwn(PAN, key) ? PAN[key] : undefined;

const inside = (start: number, length: number, from: number, to: number): number =>
  start < from ? from - start : start + length > to ? Math.max(from - start, to - start - length) : 0;

export function reveal(view: View, box: Box, size: Size, covered: { left: number; right: number } = { left: 0, right: 0 }): View {
  const margin = EDGE / 2;
  const dx = inside(view.x + box.x * view.scale, box.width * view.scale, covered.left + margin, size.width - covered.right - margin);
  const dy = inside(view.y + box.y * view.scale, box.height * view.scale, margin, size.height - FOOTER);
  return dx || dy ? { ...view, x: view.x + dx, y: view.y + dy } : view;
}
