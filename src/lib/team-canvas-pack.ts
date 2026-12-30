import { MIN_SCALE } from "./map-viewport";
import { fitTeams, type Point, type Tile, type View } from "./team-canvas";

export interface Size { width: number; height: number }

const GAP = 56;
const ORIGIN = 40;
const MARGIN = 40;
const MOST_COLUMNS = 6;
const USUAL_COLUMNS = 2;

const extent = (sizes: readonly number[]) => sizes.reduce((sum, size) => sum + size + GAP, -GAP);

/** Each department in turn under the shortest column so far. */
function stack(sizes: readonly Size[], columns: number): number[] {
  const bottoms = Array.from({ length: columns }, () => 0);
  return sizes.map(({ height }) => {
    const column = bottoms.indexOf(Math.min(...bottoms));
    bottoms[column] += height + GAP;
    return column;
  });
}

function spread(sizes: readonly Size[], columnOf: readonly number[]): Size {
  const columns = Array.from({ length: Math.max(...columnOf) + 1 }, (_, column) => sizes.filter((_size, index) => columnOf[index] === column));
  return {
    width: extent(columns.map((column) => Math.max(...column.map((size) => size.width)))),
    height: Math.max(...columns.map((column) => extent(column.map((size) => size.height)))),
  };
}

/** The column each department goes in, so that the whole office shows as large as the canvas allows. */
export function packColumns(sizes: readonly Size[], viewport: Size): number[] {
  if (!sizes.length) return [];
  const room = { width: viewport.width - MARGIN * 2, height: viewport.height - MARGIN * 2 };
  const choices = Array.from({ length: Math.min(sizes.length, MOST_COLUMNS) }, (_, index) => {
    const columnOf = stack(sizes, index + 1);
    const { width, height } = spread(sizes, columnOf);
    return { columnOf, scale: Math.min(room.width / width, room.height / height) };
  });
  if (room.width <= 0 || room.height <= 0) return choices[Math.min(USUAL_COLUMNS, choices.length) - 1].columnOf;
  return choices.reduce((chosen, choice) => (choice.scale > chosen.scale + 0.01 ? choice : chosen)).columnOf;
}

/** Every department where the person left it, else in its column. */
export function placeTeams(keys: readonly string[], sizes: readonly Size[], columnOf: readonly number[], positions: Record<string, Point>): Tile[] {
  const widths = Array.from({ length: Math.max(0, ...columnOf) + 1 }, (_, column) => Math.max(0, ...sizes.filter((_size, index) => columnOf[index] === column).map((size) => size.width)));
  const lefts = widths.map((_, column) => ORIGIN + widths.slice(0, column).reduce((sum, width) => sum + width + GAP, 0));
  const tops = widths.map(() => ORIGIN);
  return keys.map((key, index) => {
    const column = columnOf[index], y = tops[column];
    tops[column] += sizes[index].height + GAP;
    const saved = Object.hasOwn(positions, key) ? positions[key] : undefined;
    return { key, x: saved?.x ?? lefts[column], y: saved?.y ?? y, width: sizes[index].width, height: sizes[index].height };
  });
}

/** Everything in view, but never smaller than can be read: what doesn't fit then starts at the first department. */
/** Shows every department whole, down to the smallest zoom; an office too big even then starts at its top. */
export function fitDepartments(tiles: Tile[], width: number, height: number): View {
  const whole = fitTeams(tiles, width, height, MIN_SCALE);
  if (whole.scale > MIN_SCALE) return whole;
  const scale = MIN_SCALE;
  const along = (starts: readonly number[], ends: readonly number[], room: number) => {
    const start = Math.min(...starts), size = (Math.max(...ends) - start) * scale;
    return (size <= room - MARGIN * 2 ? (room - size) / 2 : MARGIN) - start * scale;
  };
  return {
    x: along(tiles.map((tile) => tile.x), tiles.map((tile) => tile.x + tile.width), width),
    y: along(tiles.map((tile) => tile.y), tiles.map((tile) => tile.y + tile.height), height),
    scale,
  };
}
