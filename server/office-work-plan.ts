import type { OfficePlan } from "../shared/office-work.ts";
import { checklistSteps } from "./drivers/plan-checklist.ts";
import { prepared } from "./message-db.ts";
import type { Message } from "./store.ts";

const ROWS_SCANNED = 400;
const PLAN_ROWS_READ = 8;
const PLAN_TOOLS = new Set(["todowrite", "update_plan"]);
const ACP_PLAN_LINE = /^Plan: \d+ of \d+ done/;

/** Claude's TodoWrite, Codex's update_plan and an ACP agent's plan line, whose detail is the engine's checklist. */
export function planOfMessage(message: Pick<Message, "kind" | "tool">): OfficePlan | undefined {
  const tool = message.kind === "activity" ? message.tool : undefined;
  if (!tool || typeof tool.input !== "string" || !(PLAN_TOOLS.has(tool.name.toLowerCase()) || ACP_PLAN_LINE.test(tool.name))) return undefined;
  const steps = checklistSteps(tool.input);
  return steps ? { steps, done: steps.filter((step) => step.state === "done").length, total: steps.length } : undefined;
}

/** The newest plan among the conversation's newest rows between `from` and `until`; by `botId` alone when given. */
export function latestPlan(threadId: string, from: number, until = Number.MAX_SAFE_INTEGER, botId?: string): OfficePlan | undefined {
  const rows = prepared(
    `SELECT json FROM (SELECT json, kind, at, rowid AS row FROM messages WHERE thread_id = ? AND at >= ? AND at <= ? ORDER BY at DESC, rowid DESC LIMIT ${ROWS_SCANNED})
     WHERE kind = 'activity' AND json_extract(json, '$.tool.input') LIKE '- [%'${botId === undefined ? "" : " AND json_extract(json, '$.from.botId') = ?"} ORDER BY at DESC, row DESC LIMIT ${PLAN_ROWS_READ}`,
  ).all(threadId, from, until, ...(botId === undefined ? [] : [botId])) as Array<{ json: string }>;
  for (const row of rows) {
    const plan = planOfMessage(JSON.parse(row.json) as Message);
    if (plan) return plan;
  }
  return undefined;
}
