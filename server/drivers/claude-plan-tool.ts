// Claude Code 2.1.358 offers its current models no plan tool. The first setting brings one back, and the second makes it
// TodoWrite, whose every call carries the whole checklist, instead of the TaskCreate family. It never asks permission.
const PLAN_TOOL = { CLAUDE_CODE_ENABLE_TODO_TOOLS: "1", CLAUDE_CODE_ENABLE_TASKS: "0" };
const TOOL_NAME = "TodoWrite";

// Behind tool search Claude Code shows a turn only the tool's name, and Sonnet 5.5 left it unused until told this firmly.
export const PLAN_HINT = `The person follows your progress as a checklist. When a request needs more than two tool calls, first write your plan with ${TOOL_NAME} (load it with ToolSearch "select:${TOOL_NAME}" if needed). Call it again each time a step starts or finishes, and once more at the end so that every finished step is ticked. A quick answer needs no plan.`;

export function withPlanTool(env: NodeJS.ProcessEnv, instanceEnvironment: NodeJS.ProcessEnv = {}): void {
  for (const [name, value] of Object.entries(PLAN_TOOL)) if (!Object.hasOwn(instanceEnvironment, name)) env[name] = value;
}

/** A turn's instructions with the plan hint, when that turn is given the plan tool. */
export function withPlanHint(system: string | undefined, turn: { env: NodeJS.ProcessEnv; tools?: readonly string[]; disallowed: readonly string[] }): string | undefined {
  const offered = Object.entries(PLAN_TOOL).every(([name, value]) => turn.env[name] === value)
    && (turn.tools === undefined || turn.tools.includes(TOOL_NAME)) && !turn.disallowed.includes(TOOL_NAME);
  return offered ? [system, PLAN_HINT].filter(Boolean).join("\n\n") : system;
}
