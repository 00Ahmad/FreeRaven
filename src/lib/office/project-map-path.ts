import type { Point } from "../team-canvas";

const MIN_BEND = 30;

export function edgePath(points: readonly Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let path = `M${first.x} ${first.y}`;
  let from = first;
  rest.forEach((to, index) => {
    if (index % 2 === 1) path += ` L${to.x} ${to.y}`;
    else {
      const bend = Math.max(MIN_BEND, (to.x - from.x) / 2);
      path += ` C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
    }
    from = to;
  });
  return path;
}
