import { describe, expect, it } from "vitest";

import { graphShapeProblem, runProblems, workflowGraphSchema, type WorkflowBox, type WorkflowGraph, type WorkflowLine } from "./format.ts";
import { boxPrompt, chosenOutput, readyBoxes, runPlan, scheduleCron, withoutOutputLine, type WorkflowRun } from "./run.ts";

const at = { x: 0, y: 0 };
const port = (id: string) => ({ id, name: id });
const start = (): WorkflowBox => ({ id: "start", kind: "start", at, title: "Start", outputs: [port("go")], runButton: true });
const step = (id: string, outputs = ["out"], y = 0): WorkflowBox => ({
  id, kind: "instruction", at: { x: 0, y }, title: id, instruction: `do ${id}`, botId: "", inputs: [port("in")], outputs: outputs.map(port),
});
const end = (id = "end"): WorkflowBox => ({ id, kind: "end", at, title: id, inputs: [port("in")] });
const line = (id: string, from: string, to: string, fromPort = from === "start" ? "go" : "out"): WorkflowLine =>
  ({ id, from: { box: from, port: fromPort }, to: { box: to, port: "in" } });
const arrival = (lineId: string, at = 1) => ({ lineId, text: lineId, at });

describe("graph shape", () => {
  it("accepts a Start → step → End graph", () => {
    const graph = { boxes: [start(), step("a"), end()], lines: [line("l1", "start", "a"), line("l2", "a", "end")] };
    expect(workflowGraphSchema.safeParse(graph).success).toBe(true);
  });

  it("refuses a line to a connector that is gone, two Start boxes, or a repeated line", () => {
    expect(graphShapeProblem({ boxes: [start(), step("a")], lines: [line("l1", "start", "missing")] })).toMatch(/gone/);
    expect(graphShapeProblem({ boxes: [start(), { ...start(), id: "s2" }], lines: [] })).toMatch(/one Start/);
    expect(graphShapeProblem({ boxes: [start(), step("a")], lines: [line("l1", "start", "a"), line("l2", "start", "a")] })).toMatch(/same connectors/);
  });

  it("names what a run still needs", () => {
    const graph = { boxes: [start(), { ...step("a"), instruction: " ", botId: "gone" }], lines: [] };
    expect(runProblems({ graph, agentId: "agent" }, (id) => id === "agent")).toEqual([
      "Add an End box.", "Write the instruction in a.", "Pick a bot for a: its bot was removed.", "Connect something into a.", "Connect the Start box to a box.",
    ]);
  });
});

describe("join rule", () => {
  const fanIn: WorkflowGraph = {
    boxes: [start(), step("jira"), step("slack"), step("plan"), end()],
    lines: [line("s1", "start", "jira"), line("s2", "start", "slack"), line("j", "jira", "plan"), line("k", "slack", "plan"), line("e", "plan", "end")],
  };

  it("waits for every line that can still fire", () => {
    expect(readyBoxes(fanIn, { plan: [arrival("j")], slack: [arrival("s2")] })).toEqual(["slack"]);
    expect(readyBoxes(fanIn, { plan: [arrival("j"), arrival("k")] })).toEqual(["plan"]);
  });

  it("runs once the other branch can no longer fire", () => {
    const branch: WorkflowGraph = {
      boxes: [start(), step("check", ["ok", "bad"]), step("fix"), step("report"), end()],
      lines: [line("s", "start", "check"), line("ok", "check", "report", "ok"), line("bad", "check", "fix", "bad"), line("f", "fix", "report"), line("e", "report", "end")],
    };
    expect(readyBoxes(branch, { report: [arrival("ok")] })).toEqual(["report"]);
    expect(readyBoxes(branch, { report: [arrival("ok")], fix: [arrival("bad")] })).toEqual(["fix"]);
  });

  it("lets a loop's first visit run without waiting on its own loop-back line", () => {
    const loop: WorkflowGraph = {
      boxes: [start(), step("work"), step("review", ["done", "again"]), end()],
      lines: [line("s", "start", "work"), line("w", "work", "review"), line("back", "review", "work", "again"), line("d", "review", "end", "done")],
    };
    expect(readyBoxes(loop, { work: [arrival("s")] })).toEqual(["work"]);
    expect(readyBoxes(loop, { work: [arrival("back")] })).toEqual(["work"]);
  });

  it("does not run a box while its source runs", () => {
    expect(readyBoxes(fanIn, { plan: [arrival("j")] }, "slack")).toEqual([]);
  });
});

describe("output choice", () => {
  const outputs = [{ id: "ok", name: "All good" }, { id: "bad", name: "Needs fixing" }];

  it("reads the last OUTPUT line by name or id, in any case", () => {
    expect(chosenOutput("Checked.\nOUTPUT: all good", outputs)).toBe("ok");
    expect(chosenOutput("OUTPUT: ok\nthen\n**OUTPUT:** Needs fixing", outputs)).toBe("bad");
    expect(chosenOutput("Checked, no line", outputs)).toBeUndefined();
    expect(chosenOutput("OUTPUT: maybe", outputs)).toBeUndefined();
  });

  it("drops the OUTPUT line from the result", () => {
    expect(withoutOutputLine("Two PRs failed.\nOUTPUT: bad")).toBe("Two PRs failed.");
  });
});

describe("box prompt", () => {
  it("carries results in, names the teammate and asks for an output when there are several", () => {
    const graph = { boxes: [start(), step("jira"), step("check", ["ok", "bad"])], lines: [line("j", "jira", "check")] };
    const box = graph.boxes[2] as Extract<WorkflowBox, { kind: "instruction" }>;
    const text = boxPrompt({ workflowName: "Daily", box, graph, arrivals: [arrival("j")], handTo: { id: "qa-1", name: "QA" } });
    expect(text).toContain('Workflow "Daily", step "check".');
    expect(text).toContain('--- From "jira" ---\nj');
    expect(text).toContain("Hand this step to QA (bot id qa-1)");
    expect(text).toContain("OUTPUT: <ok | bad>");
  });
});

describe("plan and schedule", () => {
  it("lists Instruction boxes top to bottom and hides the ones a finished run skipped", () => {
    const graph = { boxes: [start(), step("b", ["out"], 200), step("a", ["out"], 100), end()], lines: [] };
    const run = { graph, status: "running", boxes: { a: { state: "done", visits: 1 }, b: { state: "running", visits: 1 } } } as Pick<WorkflowRun, "graph" | "boxes" | "status">;
    expect(runPlan(run)).toEqual({ steps: [{ text: "a", state: "done" }, { text: "b", state: "doing" }], done: 1, total: 2 });
    expect(runPlan({ ...run, status: "done", boxes: { a: { state: "done", visits: 1 }, b: { state: "skipped", visits: 0 } } }).steps).toEqual([{ text: "a", state: "done" }]);
  });

  it("turns weekdays and a time into cron", () => {
    expect(scheduleCron({ days: [5, 1, 3], time: "09:30", timeZone: "Asia/Karachi" })).toEqual({ type: "cron", expression: "30 9 * * 1,3,5", timeZone: "Asia/Karachi" });
    expect(scheduleCron({ days: [0, 1, 2, 3, 4, 5, 6], time: "18:00", timeZone: "UTC" }).expression).toBe("0 18 * * *");
  });
});
