import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import type { Point } from "../team-canvas";
import { packColumns, placeTeams, type Size } from "../team-canvas-pack";
import { layoutColumns, type ColumnVertex } from "./project-map-columns";
import type { MapFrameInput } from "./project-map-frames";
import { finishedVertex, goalGraph, type MapGraphOptions, type MapLinkKind } from "./project-map-graph";
import { heldUpBy } from "./dependencies";
import { isLeadRow } from "./project-map-rows";

export const NODE_WIDTH = 196;
export const CARD_HEIGHT = 78;
export const HOLDING_HEIGHT = 20;
export const FINISHED_HEIGHT = 44;
export const NOTE_HEIGHT = 20;
const HIDDEN_NOTE_LINES = 2;
const NOTE_GAP = 4;
const COLUMN_GAP = 72;
const ROW_GAP = 14;
const GOAL_GAP = 30;
const FRAME_INSET = 20;
const FRAME_HEADER = 44;
const FRAME_MIN_WIDTH = 280;
const FILES_SHOWN = 2;
export const SINGLES_LABEL = 28;
const SINGLES_COLUMNS = 3;

interface Box extends Point { width: number; height: number }

/** Where a card stands in the chain from the goal's lead down to the first stuck task, while "What's blocking" is on. */
export type BlockingMark = "chain" | "stuck";

/** A link drawn on the map: one of the goal's own, or one on its blocking chain. */
export type MapEdgeKind = MapLinkKind | "blocking";

export type MapNode = Box & {
  id: string;
  goalId: string;
  below: number;
} & (
  | { kind: "goal"; goal: OfficeGoal; lead?: OfficeWorkRow; live: OfficeWorkRow[]; alsoIn: string[]; blocked: boolean; blocking?: BlockingMark; stuck?: OfficeWorkRow }
  | { kind: "task"; goal: OfficeGoal; row: OfficeWorkRow; live: OfficeWorkRow[]; holding: number; files: string[]; moreFiles: number; blocking?: BlockingMark }
  | { kind: "finished"; rows: OfficeWorkRow[]; done: number; stopped: number }
  | { kind: "single"; row: OfficeWorkRow }
);
export type GoalMapNode = Extract<MapNode, { kind: "goal" }>;
export type TaskMapNode = Extract<MapNode, { kind: "task" }>;
export type FinishedMapNode = Extract<MapNode, { kind: "finished" }>;
export type SingleMapNode = Extract<MapNode, { kind: "single" }>;

export interface MapEdge {
  id: string;
  goalId: string;
  from: string;
  to: string;
  kind: MapEdgeKind;
  points: Point[];
}

export interface MapGoal {
  id: string;
  title: string;
  nodes: MapNode[];
  /** Set on the island of a department's single tasks: where its name goes, above its cards. */
  label?: Point;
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
  /** Marks each goal's blocking chain. */
  showBlocking?: boolean;
  /** The room the map is shown in. Without it departments stack. */
  room?: Size;
}

type Unplaced<T> = T extends unknown ? Omit<T, "x" | "y"> : never;
interface Island { goal: MapGoal; edges: MapEdge[]; width: number; height: number }

const notesHeight = (lines: number): number => lines > 0 ? NOTE_GAP + lines * NOTE_HEIGHT : 0;

function layoutGoal(goal: OfficeGoal, alsoIn: string[], options: ProjectMapOptions): Island {
  const { live, tasks, folded, links, columns } = goalGraph(goal, options);
  const nodeId = (vertex: string) => `${goal.id}:${vertex}`;
  const common = { goalId: goal.id, width: NODE_WIDTH };
  const unplaced = new Map<string, Unplaced<MapNode>>();
  const lead = live.find((row) => isLeadRow(row, goal));
  const vertexOf = (rowId: string) => (rowId === lead?.id ? goal.id : rowId);
  const shown = new Set([goal.id, ...tasks.map((row) => row.id)]);
  const chain = options.showBlocking ? (goal.blocking ?? []).map(vertexOf).filter((vertex) => shown.has(vertex)) : [];
  const stuckVertex = chain.at(-1);
  const markOf = (vertex: string): { blocking?: BlockingMark } =>
    !chain.includes(vertex) ? {} : { blocking: vertex === stuckVertex ? "stuck" : "chain" };
  const stuckRow = stuckVertex === goal.id ? lead : tasks.find((row) => row.id === stuckVertex);
  unplaced.set(goal.id, {
    ...common, id: nodeId(goal.id), kind: "goal", goal, ...(lead ? { lead } : {}), live, alsoIn, blocked: chain.length > 0, ...markOf(goal.id),
    ...(stuckRow ? { stuck: stuckRow } : {}), height: CARD_HEIGHT,
    below: notesHeight((goal.hidden > 0 ? HIDDEN_NOTE_LINES : 0) + (alsoIn.length ? 1 : 0) + (stuckVertex === goal.id ? 1 : 0)),
  });
  if (folded.length) {
    const stopped = folded.filter((row) => row.state === "stopped").length;
    unplaced.set(finishedVertex(goal), { ...common, id: nodeId(finishedVertex(goal)), kind: "finished", rows: folded, done: folded.length - stopped, stopped, height: FINISHED_HEIGHT, below: 0 });
  }
  for (const row of tasks) {
    const holding = options.attention.has(row.id) ? heldUpBy(row, live).length : 0;
    const all = options.showFiles ? row.files ?? [] : [];
    const files = all.slice(0, FILES_SHOWN);
    const moreFiles = all.length - files.length;
    unplaced.set(row.id, {
      ...common, id: nodeId(row.id), kind: "task", goal, row, live, holding, files, moreFiles, ...markOf(row.id),
      height: CARD_HEIGHT + (holding > 0 ? HOLDING_HEIGHT : 0), below: notesHeight((row.id === stuckVertex ? 1 : 0) + files.length + (moreFiles > 0 ? 1 : 0)),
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
      id: `${nodeId(from)}>${to}`, goalId: goal.id, from: nodeId(from), to: nodeId(to), kind: chain.includes(from) && chain.includes(to) ? "blocking" : kind,
      points: points[index]!.map(({ x, y }) => ({ x, y: y - top })),
    })),
    width: Math.max(...nodes.map((node) => node.x + node.width)),
    height: bottom - top,
  };
}

function layoutSingles(key: string, rows: readonly OfficeWorkRow[]): Island {
  const id = `singles:${key}`;
  const columns = Math.min(rows.length, SINGLES_COLUMNS);
  const nodes = rows.map((row, index): MapNode => ({
    id: `${id}:${row.id}`, goalId: id, kind: "single", row, width: NODE_WIDTH, height: CARD_HEIGHT, below: 0,
    x: (index % columns) * (NODE_WIDTH + ROW_GAP), y: SINGLES_LABEL + Math.floor(index / columns) * (CARD_HEIGHT + ROW_GAP),
  }));
  const lines = Math.ceil(rows.length / columns);
  return {
    goal: { id, title: "", nodes, label: { x: 0, y: 0 } },
    edges: [],
    width: columns * NODE_WIDTH + (columns - 1) * ROW_GAP,
    height: SINGLES_LABEL + lines * CARD_HEIGHT + (lines - 1) * ROW_GAP,
  };
}

interface Placed { frame: Omit<MapFrame, "x" | "y">; edges: MapEdge[] }

/** One department's goals under each other, then its single tasks, at the frame's own corner. */
function layoutFrame({ key, name, goals, singles, alsoIn }: MapFrameInput, options: ProjectMapOptions): Placed {
  const islands = goals.map((goal) => layoutGoal(goal, alsoIn[goal.id] ?? [], options));
  if (singles.length) islands.push(layoutSingles(key, singles));
  const edges: MapEdge[] = [];
  let y = FRAME_HEADER;
  const placed = islands.map((island, place): MapGoal => {
    if (place > 0) y += GOAL_GAP;
    const top = y;
    const move = <T extends Point>(point: T): T => ({ ...point, x: point.x + FRAME_INSET, y: point.y + top });
    edges.push(...island.edges.map((edge) => ({ ...edge, points: edge.points.map(move) })));
    y += island.height;
    return { ...island.goal, nodes: island.goal.nodes.map(move), ...(island.goal.label ? { label: move(island.goal.label) } : {}) };
  });
  const width = Math.max(FRAME_MIN_WIDTH, ...islands.map((island) => island.width + 2 * FRAME_INSET));
  return { frame: { key, name, goals: placed, width, height: y + FRAME_INSET }, edges };
}

const ROOM_STEP = 100;
const roundedUp = ({ width, height }: Size): Size => ({ width: Math.ceil(width / ROOM_STEP) * ROOM_STEP, height: Math.ceil(height / ROOM_STEP) * ROOM_STEP });

/** The room a map is laid out for, in steps so a small resize never moves a department; none until it is measured. */
export const mapRoom = ({ width, height }: Size): Size | undefined =>
  width > 0 && height > 0 ? { width: Math.floor(width / ROOM_STEP) * ROOM_STEP, height: Math.floor(height / ROOM_STEP) * ROOM_STEP } : undefined;

export function layoutProjectMap(inputs: readonly MapFrameInput[], options: ProjectMapOptions): ProjectMapLayout {
  if (!inputs.length) return { width: 0, height: 0, frames: [], edges: [] };
  const laid = inputs.map((input) => layoutFrame(input, options));
  const sizes = laid.map(({ frame }) => ({ width: frame.width, height: frame.height }));
  const columnOf = options.room ? packColumns(sizes.map(roundedUp), options.room) : sizes.map(() => 0);
  const columnWidth = (column: number) => Math.max(...sizes.filter((_size, index) => columnOf[index] === column).map((size) => size.width));
  const tiles = placeTeams(laid.map(({ frame }) => frame.key), sizes, columnOf, {});
  const left = Math.min(...tiles.map((tile) => tile.x)), top = Math.min(...tiles.map((tile) => tile.y));
  const frames: MapFrame[] = [];
  const edges: MapEdge[] = [];
  laid.forEach(({ frame, edges: own }, index) => {
    const tile = tiles[index]!;
    const move = <T extends Point>(point: T): T => ({ ...point, x: point.x + tile.x - left, y: point.y + tile.y - top });
    frames.push({
      ...frame, x: tile.x - left, y: tile.y - top, width: columnWidth(columnOf[index]!),
      goals: frame.goals.map((goal) => ({ ...goal, nodes: goal.nodes.map(move), ...(goal.label ? { label: move(goal.label) } : {}) })),
    });
    edges.push(...own.map((edge) => ({ ...edge, points: edge.points.map(move) })));
  });
  return {
    width: Math.max(...frames.map((frame) => frame.x + frame.width)),
    height: Math.max(...frames.map((frame) => frame.y + frame.height)),
    frames, edges,
  };
}
