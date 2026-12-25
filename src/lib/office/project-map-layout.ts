import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import type { Point } from "../team-canvas";
import { layoutColumns, type ColumnVertex } from "./project-map-columns";
import type { MapFrameInput } from "./project-map-frames";
import { finishedVertex, goalGraph, type MapGraphOptions, type MapLinkKind } from "./project-map-graph";
import { holdingCount, isLeadRow } from "./project-map-rows";

export const NODE_WIDTH = 196;
export const CARD_HEIGHT = 78;
export const HOLDING_HEIGHT = 20;
export const FINISHED_HEIGHT = 44;
export const NOTE_HEIGHT = 20;
const NOTE_GAP = 4;
const COLUMN_GAP = 72;
const ROW_GAP = 14;
const GOAL_GAP = 30;
const FRAME_INSET = 20;
const FRAME_HEADER = 44;
const FRAME_GAP = 28;
const FILES_SHOWN = 2;

interface Box extends Point { width: number; height: number }

export type MapNode = Box & {
  id: string;
  goalId: string;
  below: number;
} & (
  | { kind: "goal"; goal: OfficeGoal; lead?: OfficeWorkRow; live: OfficeWorkRow[] }
  | { kind: "task"; goal: OfficeGoal; row: OfficeWorkRow; live: OfficeWorkRow[]; holding: number; files: string[]; moreFiles: number }
  | { kind: "finished"; rows: OfficeWorkRow[]; done: number; stopped: number }
);
export type GoalMapNode = Extract<MapNode, { kind: "goal" }>;
export type TaskMapNode = Extract<MapNode, { kind: "task" }>;
export type FinishedMapNode = Extract<MapNode, { kind: "finished" }>;

export interface MapEdge {
  id: string;
  goalId: string;
  from: string;
  to: string;
  kind: MapLinkKind;
  points: Point[];
}

export interface MapGoal {
  id: string;
  title: string;
  nodes: MapNode[];
}

export interface MapFrame extends Box {
  key: string;
  name: string;
  goals: MapGoal[];
}

export interface ProjectMapLayout {
  width: number;
  height: number;
  frames: MapFrame[];
  edges: MapEdge[];
}

export interface ProjectMapOptions extends MapGraphOptions {
  showFiles: boolean;
}

type Unplaced<T> = T extends unknown ? Omit<T, "x" | "y"> : never;
interface Island { goal: MapGoal; edges: MapEdge[]; width: number; height: number }

const notesHeight = (lines: number): number => lines > 0 ? NOTE_GAP + lines * NOTE_HEIGHT : 0;

function layoutGoal(goal: OfficeGoal, options: ProjectMapOptions): Island {
  const { live, tasks, folded, links, columns } = goalGraph(goal, options);
  const nodeId = (vertex: string) => `${goal.id}:${vertex}`;
  const common = { goalId: goal.id, width: NODE_WIDTH };
  const unplaced = new Map<string, Unplaced<MapNode>>();
  const lead = live.find((row) => isLeadRow(row, goal));
  unplaced.set(goal.id, { ...common, id: nodeId(goal.id), kind: "goal", goal, ...(lead ? { lead } : {}), live, height: CARD_HEIGHT, below: notesHeight(goal.hidden > 0 ? 1 : 0) });
  if (folded.length) {
    const stopped = folded.filter((row) => row.state === "stopped").length;
    unplaced.set(finishedVertex(goal), { ...common, id: nodeId(finishedVertex(goal)), kind: "finished", rows: folded, done: folded.length - stopped, stopped, height: FINISHED_HEIGHT, below: 0 });
  }
  for (const row of tasks) {
    const holding = holdingCount(row, live, options.now);
    const all = options.showFiles ? row.files ?? [] : [];
    const files = all.slice(0, FILES_SHOWN);
    const moreFiles = all.length - files.length;
    unplaced.set(row.id, {
      ...common, id: nodeId(row.id), kind: "task", goal, row, live, holding, files, moreFiles,
      height: CARD_HEIGHT + (holding > 0 ? HOLDING_HEIGHT : 0), below: notesHeight(files.length + (moreFiles > 0 ? 1 : 0)),
    });
  }
  const vertices = [...unplaced].map(([id, { height, below }]): ColumnVertex => ({ id, height, below, column: columns.get(id)! }));
  const { at, points } = layoutColumns(vertices, links, { width: NODE_WIDTH, column: COLUMN_GAP, row: ROW_GAP });

  const extents = [...vertices.map(({ id, height, below }) => [at.get(id)!.y, at.get(id)!.y + height + below]), ...points.flat().map(({ y }) => [y, y])];
  const top = Math.min(...extents.map((extent) => extent[0]!));
  const bottom = Math.max(...extents.map((extent) => extent[1]!));
  const nodes = [...unplaced].map(([id, node]): MapNode => ({ ...node, x: at.get(id)!.x, y: at.get(id)!.y - top }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  return {
    goal: { id: goal.id, title: goal.title, nodes },
    edges: links.map(({ from, to, kind }, index) => ({
      id: `${nodeId(from)}>${to}`, goalId: goal.id, from: nodeId(from), to: nodeId(to), kind,
      points: points[index]!.map(({ x, y }) => ({ x, y: y - top })),
    })),
    width: Math.max(...nodes.map((node) => node.x + node.width)),
    height: bottom - top,
  };
}

export function layoutProjectMap(inputs: readonly MapFrameInput[], options: ProjectMapOptions): ProjectMapLayout {
  const islands = inputs.map((input) => input.goals.map((goal) => layoutGoal(goal, options)));
  const width = inputs.length ? Math.max(0, ...islands.flat().map((island) => island.width)) + 2 * FRAME_INSET : 0;
  const frames: MapFrame[] = [];
  const edges: MapEdge[] = [];
  let y = 0;
  inputs.forEach(({ key, name }, index) => {
    const frameTop = y;
    y += FRAME_HEADER;
    const goals = islands[index]!.map((island, place): MapGoal => {
      if (place > 0) y += GOAL_GAP;
      const move = <T extends Point>(point: T): T => ({ ...point, x: point.x + FRAME_INSET, y: point.y + y });
      const goal = { ...island.goal, nodes: island.goal.nodes.map(move) };
      edges.push(...island.edges.map((edge) => ({ ...edge, points: edge.points.map(move) })));
      y += island.height;
      return goal;
    });
    y += FRAME_INSET;
    frames.push({ key, name, goals, x: 0, y: frameTop, width, height: y - frameTop });
    y += FRAME_GAP;
  });
  return { width, height: frames.length ? y - FRAME_GAP : 0, frames, edges };
}
