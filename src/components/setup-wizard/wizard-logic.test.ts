import { describe, expect, it } from "vitest";
import { canContinue, initialChoices, mcpIsOneClick, nextStep, pickManager, prepFinished, prepPlan, previousStep, setItem, stepsFor, toggle, wizardDue } from "./wizard-logic";
import { MCP_LIBRARY } from "../../../shared/mcp-library";

describe("setup wizard steps", () => {
  it("skips the login step when no AI is chosen", () => {
    expect(stepsFor({ ai: "later" })).toEqual(["ai", "mcp", "cli", "office"]);
    expect(stepsFor({ ai: "subscription" })).toEqual(["ai", "login", "mcp", "cli", "office"]);
    expect(nextStep({ ai: "later" }, "ai")).toBe("mcp");
    expect(previousStep({ ai: "later" }, "mcp")).toBe("ai");
    expect(nextStep({ ai: "local" }, "office")).toBeNull();
    expect(previousStep({ ai: "local" }, "ai")).toBeNull();
  });
  it("never blocks skipping, except an empty local model name", () => {
    const c = initialChoices();
    for (const step of ["ai", "login", "mcp", "cli", "office"] as const) expect(canContinue(c, step)).toBe(true);
    expect(canContinue({ ...c, ai: "local", model: " " }, "ai")).toBe(false);
  });
  it("toggles ids", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
  });
  it("offers only servers that need nothing typed", () => {
    expect(mcpIsOneClick(MCP_LIBRARY.find((e) => e.id === "gitlab")!)).toBe(false);
    expect(MCP_LIBRARY.some(mcpIsOneClick)).toBe(true);
  });
});

describe("preparing plan", () => {
  it("is empty when nothing was chosen", () => {
    const plan = prepPlan(initialChoices());
    expect(plan).toEqual([]);
    expect(prepFinished(plan)).toBe(true);
  });
  it("puts Ollama before its model, tools then servers, and the big download last", () => {
    const plan = prepPlan({ ...initialChoices(), ai: "local", model: "llama3.2", cli: ["git"], mcp: ["git"] });
    expect(plan.map((item) => item.key)).toEqual(["cli:ollama", "cli:git", "mcp:git", "model:llama3.2"]);
  });
  it("marks tools already here as done and tracks status", () => {
    let plan = prepPlan({ ...initialChoices(), cli: ["git"] }, new Set(["git"]));
    expect(plan[0]!.state).toBe("done");
    plan = prepPlan({ ...initialChoices(), cli: ["git"] });
    expect(prepFinished(plan)).toBe(false);
    plan = setItem(plan, "cli:git", "installing");
    expect(prepFinished(plan)).toBe(false);
    plan = setItem(plan, "cli:git", "failed", "no");
    expect(prepFinished(plan)).toBe(true);
  });
  it("picks a manager the tool supports", () => {
    expect(pickManager("git", ["cargo", "winget"])).toBe("winget");
    expect(pickManager("git", ["cargo"])).toBeUndefined();
  });
});

describe("wizard gating", () => {
  const base = { onboardedAt: null, hosted: false, remoteClient: false, localPage: true };
  it("runs for a never-onboarded local office only", () => {
    expect(wizardDue(base)).toBe(true);
    expect(wizardDue({ ...base, onboardedAt: "2026-01-01" })).toBe(false);
    expect(wizardDue({ ...base, hosted: true })).toBe(false);
    expect(wizardDue({ ...base, remoteClient: true })).toBe(false);
    expect(wizardDue({ ...base, localPage: false })).toBe(false);
  });
});
