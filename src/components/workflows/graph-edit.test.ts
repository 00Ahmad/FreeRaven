import { describe, expect, it } from "vitest";

import { workflowGraphSchema, type WorkflowGraph } from "../../../shared/workflows/format";
import { addBox, addPort, canAddBox, connect, loopBackLines, outputsOf, removeBox, removePort } from "./graph-edit";

const words = { step: "Step", start: "Start", end: "End", input: "In", output: "Out" };
const at = { x: 0, y: 0 };

function chain(): { graph: WorkflowGraph; start: string; check: string; fix: string; end: string } {
  let graph: WorkflowGraph = { boxes: [], lines: [] };
  const add = (kind: "start" | "instruction" | "end") => {
    const next = addBox(graph, kind, at, words);
    graph = next.graph;
    return next.id;
  };
  const start = add("start"), check = add("instruction"), fix = add("instruction"), end = add("end");
  graph = connect(graph, { box: start, port: "out" }, { box: check, port: "in" });
  graph = connect(graph, { box: check, port: "out" }, { box: fix, port: "in" });
  graph = connect(graph, { box: fix, port: "out" }, { box: end, port: "in" });
  return { graph, start, check, fix, end };
}

describe("workflow graph edits", () => {
  it("adds boxes with unique ids and a valid graph", () => {
    const { graph, check, fix } = chain();
    expect(check).not.toBe(fix);
    expect(workflowGraphSchema.safeParse(graph).success).toBe(true);
    expect(canAddBox(graph, "start")).toBe(false);
    expect(canAddBox(graph, "end")).toBe(true);
  });

  it("does not draw the same line twice", () => {
    const { graph, start, check } = chain();
    expect(connect(graph, { box: start, port: "out" }, { box: check, port: "in" }).lines).toHaveLength(graph.lines.length);
  });

  it("marks only the line that goes back as a loop", () => {
    const { graph, fix, check } = chain();
    const looped = connect(graph, { box: fix, port: "out" }, { box: check, port: "in" });
    const loops = loopBackLines(looped);
    expect([...loops]).toEqual([looped.lines.find((line) => line.from.box === fix && line.to.box === check)?.id]);
  });

  it("removes a port with its lines and keeps the last one", () => {
    const { graph, check } = chain();
    const twoOuts = addPort(graph, check, "out", "Needs fixing");
    const box = twoOuts.boxes.find((item) => item.id === check)!;
    const [first, second] = outputsOf(box);
    const looped = connect(twoOuts, { box: check, port: second!.id }, { box: check, port: "in" });
    const trimmed = removePort(looped, check, "out", second!.id);
    expect(trimmed.lines.some((line) => line.from.port === second!.id)).toBe(false);
    expect(removePort(trimmed, check, "out", first!.id)).toBe(trimmed);
  });

  it("drops a removed box's lines", () => {
    const { graph, check } = chain();
    const without = removeBox(graph, check);
    expect(without.lines.every((line) => line.from.box !== check && line.to.box !== check)).toBe(true);
  });
});
