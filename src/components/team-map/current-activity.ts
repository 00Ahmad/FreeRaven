import { computerStepLine } from "@/lib/computer-step";
import { activityPreview, botEngine } from "@/lib/failed-turn";
import type { AppState, Bot } from "@/state/store";

/** What the bot is doing right now, in one line: its newest tool step in the open thread, else the working thread's title. */
export function currentActivity(bot: Bot | undefined, instances: AppState["instances"]): string | undefined {
  if (!bot?.busy) return undefined;
  const open = bot.tasks?.find((task) => task.threadId === bot.threadId);
  const last = !open || open.busy ? bot.messages.findLast((message) => message.kind === "activity" && message.tool) : undefined;
  if (last?.tool) return computerStepLine(last.tool) ?? activityPreview(last.tool, botEngine(bot, instances), last.dataResult);
  return bot.tasks?.find((task) => task.busy && task.threadId !== bot.threadId && task.title.trim())?.title;
}
