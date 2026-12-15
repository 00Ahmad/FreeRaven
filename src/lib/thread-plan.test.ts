import { describe, expect, it } from "vitest";
import { isPlanStep, latestPlan, planProgress, planSteps } from "./thread-plan";

const step = (name: string, input: string | undefined, at = 1_000) => ({ at, tool: { name, input } });
const text = (at: number) => ({ at });

describe("a conversation's latest plan", () => {
  it("reads Claude's TodoWrite checklist", () => {
    const plan = latestPlan([step("TodoWrite", "- [x] Read the brief\n- [~] Write the tests\n- [ ] Ship it", 4_000)]);
    expect(plan).toEqual({
      updatedAt: 4_000,
      steps: [
        { text: "Read the brief", state: "done" },
        { text: "Write the tests", state: "doing" },
        { text: "Ship it", state: "todo" },
      ],
    });
  });

  it("reads Claude's TodoWrite input where no checklist was made, statuses as the server marks them", () => {
    const input = JSON.stringify({ todos: [
      { content: "Fix  the\nlogin", status: "in_progress", activeForm: "Fixing the login" },
      { content: "Tell the team", status: "blocked" },
      { content: "Read", status: "completed" },
    ] }, null, 2);
    expect(latestPlan([step("TodoWrite", input)])!.steps).toEqual([
      { text: "Fix the login", state: "doing" },
      { text: "Tell the team", state: "todo" },
      { text: "Read", state: "done" },
    ]);
  });

  it("reads Codex's update_plan checklist and its own plan list", () => {
    expect(latestPlan([step("update_plan", "- [~] Run the build")])!.steps).toEqual([{ text: "Run the build", state: "doing" }]);
    expect(planSteps(JSON.stringify({ plan: [{ step: "Run the build", status: "inProgress" }, { step: "Ship", status: "pending" }] })))
      .toEqual([{ text: "Run the build", state: "doing" }, { text: "Ship", state: "todo" }]);
  });

  it("reads an ACP agent's plan line, from its checklist or its raw entries", () => {
    const title = "Plan: 1 of 2 done — Write the tests";
    expect(isPlanStep(title)).toBe(true);
    expect(latestPlan([step(title, "- [x] Read\n- [~] Write the tests")])!.steps)
      .toEqual([{ text: "Read", state: "done" }, { text: "Write the tests", state: "doing" }]);
    expect(planSteps(JSON.stringify([{ content: "Read", status: "completed" }, { content: "Write", status: "pending" }])))
      .toEqual([{ text: "Read", state: "done" }, { text: "Write", state: "todo" }]);
  });

  it("skips what is not a checklist line, such as a shortened preview's note", () => {
    expect(planSteps("- [X] Read\n-[ ] not a line\n- [ ]   \n[… preview shortened]")).toEqual([{ text: "Read", state: "done" }]);
  });

  it("is nothing when the conversation has no plan step", () => {
    expect(latestPlan([])).toBeNull();
    expect(latestPlan([text(1), step("Bash", "- [x] looks like a plan"), step("Plan the trip", "- [x] Book")])).toBeNull();
    expect(isPlanStep("todowrite")).toBe(true);
    expect(isPlanStep("Plan: soon")).toBe(false);
  });

  it("is an empty plan when the latest plan has no steps", () => {
    expect(latestPlan([step("TodoWrite", JSON.stringify({ todos: [] }), 7)])).toEqual({ steps: [], updatedAt: 7 });
    expect(latestPlan([step("update_plan", undefined, 8)])).toEqual({ steps: [], updatedAt: 8 });
    expect(planSteps("[additional data omitted]")).toEqual([]);
  });

  it("takes the later plan over an earlier one, even an empty one", () => {
    const first = step("TodoWrite", "- [~] Read\n- [ ] Write", 1_000);
    const second = step("TodoWrite", "- [x] Read\n- [~] Write", 2_000);
    expect(latestPlan([first, text(1_500), second, text(2_500)])).toEqual({
      updatedAt: 2_000,
      steps: [{ text: "Read", state: "done" }, { text: "Write", state: "doing" }],
    });
    expect(latestPlan([first, second, step("TodoWrite", JSON.stringify({ todos: [] }), 3_000)])!.steps).toEqual([]);
  });

  it("counts the steps done", () => {
    expect(planProgress(latestPlan([step("TodoWrite", "- [x] A\n- [x] B\n- [~] C\n- [ ] D")])!)).toEqual({ done: 2, total: 4 });
  });
});
