import { describe, expect, it } from "vitest";
import { canContinue, cleanOfficeName, initialChoices, mcpIsOneClick, nextStep, pickManager, prepFinished, prepPercent, prepPlan, previousStep, setItem, toggle, wizardDue, WIZARD_STEPS } from "./wizard-logic";
import { MCP_LIBRARY } from "../../../shared/mcp-library";

describe("setup wizard steps", () => {
  it("goes name, AI, servers, tools, review, with no sign-in step of its own", () => {
    expect(WIZARD_STEPS).toEqual(["name", "ai", "mcp", "cli", "review"]);
    expect(nextStep("name")).toBe("ai");
    expect(previousStep("mcp")).toBe("ai");
    expect(nextStep("review")).toBeNull();
    expect(previousStep("name")).toBeNull();
  });
  it("never blocks Continue: every step can be skipped", () => {
    for (const step of WIZARD_STEPS) expect(canContinue(initialChoices(), step)).toBe(true);
  });
  it("cleans an office name", () => {
    expect(cleanOfficeName("  My   big\n office ")).toBe("My big office");
    expect(Array.from(cleanOfficeName("x".repeat(80))).length).toBe(40);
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
    expect(prepPercent(plan)).toBe(100);
  });
  it("puts tools, then servers, then the big model downloads last", () => {
    const plan = prepPlan({ ...initialChoices(), localModels: ["llama3.2:3b", "hf.co/a/b"], cli: ["git"], mcp: ["git"] });
    expect(plan.map((item) => item.key)).toEqual(["cli:git", "mcp:git", "model:llama3.2:3b", "model:hf.co/a/b"]);
    expect(plan[3]!.label).toBe("a/b");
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
  it("counts progress across items", () => {
    let plan = prepPlan({ ...initialChoices(), cli: ["git", "node"] });
    expect(prepPercent(plan)).toBe(0);
    plan = setItem(setItem(plan, "cli:git", "done"), "cli:node", "installing");
    expect(prepPercent(plan, new Map([["cli:node", 50]]))).toBe(75);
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
