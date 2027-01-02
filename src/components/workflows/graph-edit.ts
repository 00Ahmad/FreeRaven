import { MAX_BOXES, MAX_PORTS, type InstructionBox, type WorkflowBox, type WorkflowGraph, type WorkflowLine } from "../../../shared/workflows/format";

export const BOX_WIDTH = 208;
export const BOX_HEAD = 44;
export const PORT_ROW = 26;
const BOX_FOOT = 10;

export type PortSide = "in" | "out";
export interface PortRef { box: string; port: string }
export interface Point { x: number; y: number }

export const inputsOf = (box: WorkflowBox) => box.kind === "start" ? [] : box.inputs;
export const outputsOf = (box: WorkflowBox) => box.kind === "end" ? [] : box.outputs;

export function boxHeight(box: WorkflowBox): number {
  return BOX_HEAD + Math.max(inputsOf(box).length, outputsOf(box).length, 1) * PORT_ROW + BOX_FOOT;
}

export function portPoint(box: WorkflowBox, side: PortSide, portId: string): Point {
  const ports = side === "in" ? inputsOf(box) : outputsOf(box);
  const index = Math.max(0, ports.findIndex((port) => port.id === portId));
  return { x: box.at.x + (side === "in" ? 0 : BOX_WIDTH), y: box.at.y + BOX_HEAD + index * PORT_ROW + PORT_ROW / 2 };
}

export function freshId(stem: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let n = 1; ; n++) if (!used.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

const boxIds = (graph: WorkflowGraph) => graph.boxes.map((box) => box.id);

export function canAddBox(graph: WorkflowGraph, kind: WorkflowBox["kind"]): boolean {
  return graph.boxes.length < MAX_BOXES && !(kind === "start" && graph.boxes.some((box) => box.kind === "start"));
}

export function addBox(graph: WorkflowGraph, kind: WorkflowBox["kind"], at: Point, words: { step: string; start: string; end: string; input: string; output: string }): { graph: WorkflowGraph; id: string } {
  const id = freshId(kind === "instruction" ? "step" : kind, boxIds(graph));
  const inputs = [{ id: "in", name: words.input }];
  const outputs = [{ id: "out", name: words.output }];
  const steps = graph.boxes.filter((box) => box.kind === "instruction").length;
  const box: WorkflowBox = kind === "start"
    ? { id, kind, at, title: words.start, outputs, runButton: true }
    : kind === "end"
      ? { id, kind, at, title: words.end, inputs }
      : { id, kind, at, title: `${words.step} ${steps + 1}`, instruction: "", botId: "", inputs, outputs };
  return { graph: { ...graph, boxes: [...graph.boxes, box] }, id };
}

export function removeBox(graph: WorkflowGraph, id: string): WorkflowGraph {
  return {
    boxes: graph.boxes.filter((box) => box.id !== id),
    lines: graph.lines.filter((line) => line.from.box !== id && line.to.box !== id),
  };
}

export function changeBox(graph: WorkflowGraph, id: string, change: (box: WorkflowBox) => WorkflowBox): WorkflowGraph {
  return { ...graph, boxes: graph.boxes.map((box) => box.id === id ? change(box) : box) };
}

export function moveBox(graph: WorkflowGraph, id: string, at: Point): WorkflowGraph {
  return changeBox(graph, id, (box) => ({ ...box, at: { x: Math.round(at.x), y: Math.round(at.y) } }));
}

export function connect(graph: WorkflowGraph, from: PortRef, to: PortRef): WorkflowGraph {
  if (graph.lines.some((line) => same(line.from, from) && same(line.to, to))) return graph;
  const line: WorkflowLine = { id: freshId("l", graph.lines.map((one) => one.id)), from, to };
  return { ...graph, lines: [...graph.lines, line] };
}

const same = (a: PortRef, b: PortRef) => a.box === b.box && a.port === b.port;

export function removeLine(graph: WorkflowGraph, id: string): WorkflowGraph {
  return { ...graph, lines: graph.lines.filter((line) => line.id !== id) };
}

export function loopBackLines(graph: WorkflowGraph): Set<string> {
  const back = new Set<string>();
  const state = new Map<string, "open" | "done">();
  const walk = (id: string) => {
    state.set(id, "open");
    for (const line of graph.lines) {
      if (line.from.box !== id) continue;
      const seen = state.get(line.to.box);
      if (seen === "open") back.add(line.id);
      else if (!seen) walk(line.to.box);
    }
    state.set(id, "done");
  };
  const order = graph.boxes.toSorted((a, b) => Number(b.kind === "start") - Number(a.kind === "start"));
  for (const box of order) if (!state.has(box.id)) walk(box.id);
  return back;
}

type PortBox = Exclude<WorkflowBox, { kind: "start" }> | Exclude<WorkflowBox, { kind: "end" }>;

export function addPort(graph: WorkflowGraph, boxId: string, side: PortSide, name: string): WorkflowGraph {
  return changeBox(graph, boxId, (box) => {
    const ports = side === "in" ? inputsOf(box) : outputsOf(box);
    if (ports.length >= MAX_PORTS || (side === "in" && box.kind === "start") || (side === "out" && box.kind === "end")) return box;
    const port = { id: freshId(side, ports.map((one) => one.id)), name };
    return side === "in" ? { ...(box as PortBox), inputs: [...ports, port] } as WorkflowBox : { ...(box as PortBox), outputs: [...ports, port] } as WorkflowBox;
  });
}

export function renamePort(graph: WorkflowGraph, boxId: string, side: PortSide, portId: string, name: string): WorkflowGraph {
  return changeBox(graph, boxId, (box) => {
    const ports = (side === "in" ? inputsOf(box) : outputsOf(box)).map((port) => port.id === portId ? { ...port, name } : port);
    return (side === "in" ? { ...box, inputs: ports } : { ...box, outputs: ports }) as WorkflowBox;
  });
}

export function removePort(graph: WorkflowGraph, boxId: string, side: PortSide, portId: string): WorkflowGraph {
  const box = graph.boxes.find((one) => one.id === boxId);
  if (!box || (side === "in" ? inputsOf(box) : outputsOf(box)).length <= 1) return graph;
  const changed = changeBox(graph, boxId, (one) => {
    const ports = (side === "in" ? inputsOf(one) : outputsOf(one)).filter((port) => port.id !== portId);
    return (side === "in" ? { ...one, inputs: ports } : { ...one, outputs: ports }) as WorkflowBox;
  });
  const end = side === "in" ? "to" : "from";
  return { ...changed, lines: changed.lines.filter((line) => !(line[end].box === boxId && line[end].port === portId)) };
}

export const isInstructionBox = (box: WorkflowBox | undefined): box is InstructionBox => box?.kind === "instruction";
