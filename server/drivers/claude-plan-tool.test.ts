import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { useClaudeTurns } from "../testing/claude-driver-turns.ts";
import { PLAN_HINT, withPlanHint, withPlanTool } from "./claude-plan-tool.ts";
import { claudeEnvironment } from "./claude.ts";

const settings = (env: NodeJS.ProcessEnv) => [env.CLAUDE_CODE_ENABLE_TODO_TOOLS, env.CLAUDE_CODE_ENABLE_TASKS];

describe("Claude Code's plan tool", () => {
  it("is on for every process an instance starts, whatever the server itself was started with", () => {
    expect(settings(claudeEnvironment(null, { PATH: "/usr/bin" }))).toEqual(["1", "0"]);
    expect(settings(claudeEnvironment("claude-haiku-5-5", { PATH: "/usr/bin", CLAUDE_CODE_ENABLE_TODO_TOOLS: "0", CLAUDE_CODE_ENABLE_TASKS: "1" }))).toEqual(["1", "0"]);
  });

  it("keeps what the person set for this engine", () => {
    const own = { CLAUDE_CODE_ENABLE_TODO_TOOLS: "0" };
    expect(settings(claudeEnvironment(null, { PATH: "/usr/bin", ...own }, undefined, own))).toEqual(["0", "0"]);
    const env = { CLAUDE_CODE_ENABLE_TASKS: "1" };
    withPlanTool(env, { CLAUDE_CODE_ENABLE_TASKS: "1" });
    expect(settings(env)).toEqual(["1", "1"]);
  });
});

describe("the hint to use it", () => {
  const on = { CLAUDE_CODE_ENABLE_TODO_TOOLS: "1", CLAUDE_CODE_ENABLE_TASKS: "0" };

  it("follows a turn's own instructions, or stands alone", () => {
    expect(withPlanHint("Be brief.", { env: on, disallowed: [] })).toBe(`Be brief.\n\n${PLAN_HINT}`);
    expect(withPlanHint(undefined, { env: on, disallowed: [] })).toBe(PLAN_HINT);
  });

  it.each([
    ["the person turned the tool off", { env: { ...on, CLAUDE_CODE_ENABLE_TODO_TOOLS: "0" }, disallowed: [] }],
    ["the turn's tools leave it out", { env: on, tools: ["Read"], disallowed: [] }],
    ["the turn forbids it", { env: on, disallowed: ["TodoWrite"] }],
  ])("is left out when %s", (_, turn) => { expect(withPlanHint("Be brief.", turn)).toBe("Be brief."); });
});

describe("a turn's own tool rules", () => {
  const fx = useClaudeTurns();

  it.each(["ask", "edits", "auto", "full"] as const)("never leave out the plan tool, at %s", async (approvalMode) => {
    const dump = join(fx.scratch, `dump-${approvalMode}.json`);
    process.env.FAKE_CLAUDE_DUMP = dump;
    await fx.create();
    await fx.instance.adapter.sendTurn({ threadId: `t-${approvalMode}`, text: "plan it", approvalMode });
    await fx.recorder.until((event) => event.type === "turn.completed");
    const { argv, env } = JSON.parse(readFileSync(dump, "utf8")) as { argv: string[]; env: Record<string, string> };
    expect(settings(env)).toEqual(["1", "0"]);
    expect(argv).not.toContain("--tools");
    expect(argv[argv.indexOf("--disallowedTools") + 1]!.split(",")).not.toContain("TodoWrite");
  });
});
