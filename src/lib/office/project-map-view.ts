import { MAX_SCALE, MIN_SCALE, revealBy } from "../map-viewport";
import { fitTeams, type Point, type View } from "../team-canvas";
import type { MapFrame } from "./project-map-layout";

export { panForKey, zoomBy } from "../map-viewport";
export const MIN_ZOOM = MIN_SCALE;
export const MAX_ZOOM = MAX_SCALE;
const EDGE = 40;
const FOOTER = 58;

interface Size { width: number; height: number }
interface Box extends Point, Size {}

export function fitMap(frames: readonly MapFrame[], size: Size): View {
  const view = fitTeams([...frames], size.width, size.height - FOOTER, MIN_SCALE);
  const start = (at: number, length: number, room: number) => length * view.scale > room - EDGE ? EDGE / 2 : at;
  const width = Math.max(0, ...frames.map((frame) => frame.x + frame.width));
  const height = Math.max(0, ...frames.map((frame) => frame.y + frame.height));
  return { scale: view.scale, x: start(view.x, width, size.width), y: start(view.y, height, size.height - FOOTER) };
}

export function reveal(view: View, box: Box, size: Size, covered: { left: number; right: number } = { left: 0, right: 0 }): View {
  const margin = EDGE / 2;
  const { x: dx, y: dy } = revealBy(
    { x: view.x + box.x * view.scale, y: view.y + box.y * view.scale, width: box.width * view.scale, height: box.height * view.scale },
    { x: covered.left + margin, y: margin, width: size.width - covered.left - covered.right - margin * 2, height: size.height - FOOTER - margin },
  );
  return dx || dy ? { ...view, x: view.x + dx, y: view.y + dy } : view;
}
