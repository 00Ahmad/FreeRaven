import type { Point } from "../team-canvas";

export interface ColumnVertex {
  id: string;
  height: number;
  below: number;
  column: number;
}

export interface ColumnGaps {
  width: number;
  column: number;
  row: number;
}

export interface ColumnLink { from: string; to: string }

export interface ColumnLayout {
  at: Map<string, Point>;
  points: Point[][];
}

const LANE_HEIGHT = 12;
const OUT_SPREAD = 7;
const IN_SPREAD = 11;
const PORT_MARGIN = 12;

interface Slot { id: string; height: number; below: number; order: number }

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

export function stackNear(boxes: ReadonlyArray<{ height: number; want: number }>, gap: number): number[] {
  const blocks: Array<{ wants: number[]; mean: number }> = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const { height, want } of boxes) {
    offsets.push(offset);
    let block = { wants: [want - offset], mean: want - offset };
    while (blocks.length && blocks.at(-1)!.mean > block.mean) {
      const wants = [...blocks.pop()!.wants, ...block.wants];
      block = { wants, mean: mean(wants) };
    }
    blocks.push(block);
    offset += height + gap;
  }
  return blocks.flatMap((block) => block.wants.map(() => Math.round(block.mean))).map((top, index) => top + offsets[index]!);
}

function port(index: number, count: number, spread: number, height: number): number {
  if (count < 2) return 0;
  return (index - (count - 1) / 2) * Math.min(spread, (height - 2 * PORT_MARGIN) / (count - 1));
}

export function layoutColumns(vertices: readonly ColumnVertex[], links: readonly ColumnLink[], gaps: ColumnGaps): ColumnLayout {
  const byId = new Map(vertices.map((vertex) => [vertex.id, vertex]));
  const columns: Slot[][] = [];
  const put = (column: number, slot: Omit<Slot, "order">) => {
    const slots = (columns[column] ??= []);
    slots.push({ ...slot, order: slots.length });
  };
  for (const { id, height, below, column } of vertices) put(column, { id, height, below });

  const before = new Map<string, string[]>();
  const routes = links.map(({ from, to }, index) => {
    const lanes: string[] = [];
    for (let column = byId.get(from)!.column + 1; column < byId.get(to)!.column; column++) {
      const id = `lane:${index}:${column}`;
      put(column, { id, height: LANE_HEIGHT, below: 0 });
      lanes.push(id);
    }
    const route = [from, ...lanes, to];
    route.slice(1).forEach((id, hop) => before.set(id, [...(before.get(id) ?? []), route[hop]!]));
    return route;
  });

  const middle = new Map<string, number>();
  const at = new Map<string, Point>();
  columns.forEach((slots, column) => {
    const wanted = slots.map((slot) => ({ slot, middle: mean((before.get(slot.id) ?? []).map((id) => middle.get(id) ?? 0)) }))
      .sort((a, b) => a.middle - b.middle || a.slot.order - b.slot.order);
    const tops = stackNear(wanted.map(({ slot, middle: want }) => ({ height: slot.height + slot.below, want: want - slot.height / 2 })), gaps.row);
    wanted.forEach(({ slot }, index) => {
      at.set(slot.id, { x: column * (gaps.width + gaps.column), y: tops[index]! });
      middle.set(slot.id, tops[index]! + slot.height / 2);
    });
  });

  const starts = new Map<number, number>(), ends = new Map<number, number>();
  const spreadPorts = (key: "from" | "to", neighbour: (route: string[]) => string, spread: number, offsets: Map<number, number>) => {
    const groups = new Map<string, number[]>();
    links.forEach((link, index) => groups.set(link[key], [...(groups.get(link[key]) ?? []), index]));
    for (const [id, group] of groups) {
      group.sort((a, b) => middle.get(neighbour(routes[a]!))! - middle.get(neighbour(routes[b]!))! || a - b)
        .forEach((index, place) => offsets.set(index, port(place, group.length, spread, byId.get(id)!.height)));
    }
  };
  spreadPorts("from", (route) => route[1]!, OUT_SPREAD, starts);
  spreadPorts("to", (route) => route.at(-2)!, IN_SPREAD, ends);

  const points = routes.map((route, index) => route.flatMap((id, hop): Point[] => {
    const { x } = at.get(id)!;
    const y = middle.get(id)!;
    if (hop === 0) return [{ x: x + gaps.width, y: y + starts.get(index)! }];
    if (hop === route.length - 1) return [{ x, y: y + ends.get(index)! }];
    return [{ x, y }, { x: x + gaps.width, y }];
  }));
  return { at: new Map(vertices.map(({ id }) => [id, at.get(id)!])), points };
}
