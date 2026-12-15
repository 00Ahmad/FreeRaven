import type { OfficePlan, TeamMapTask } from "../shared/office-work.ts";
import type { BotRecord, TaskRecord } from "./store.ts";

const CURRENT = new Set(["working", "waiting-on-you", "parked.computer"]);

export interface TeamMapTasksInput {
  bots: ReadonlyArray<Pick<BotRecord, "id" | "tasks">>;
  /** Security invariant: a bot's task is listed only when this passes for its conversation. */
  visible(threadId: string): boolean;
  /** When the conversation's open work began, so an older request's plan is not shown as this one's. */
  workSince(task: Pick<TaskRecord, "threadId" | "turnStartedAt" | "createdAt">): number;
  planOf(threadId: string, from: number): OfficePlan | undefined;
}

const startedAt = (task: Pick<TaskRecord, "turnStartedAt" | "updatedAt" | "createdAt">) => task.turnStartedAt ?? task.updatedAt ?? task.createdAt;

/** The conversation a bot is on now: its newest one with a turn running, parked on a computer or waiting on the person. */
export function currentTask<T extends Pick<TaskRecord, "busy" | "activity" | "archivedAt" | "turnStartedAt" | "updatedAt" | "createdAt">>(tasks: readonly T[] = []): T | undefined {
  return tasks.filter((task) => !task.archivedAt && (task.busy || CURRENT.has(task.activity ?? "")))
    .reduce<T | undefined>((newest, task) => !newest || startedAt(task) > startedAt(newest) ? task : newest, undefined);
}

export function teamMapTasks(input: TeamMapTasksInput): TeamMapTask[] {
  return input.bots.flatMap((bot) => {
    const task = currentTask(bot.tasks);
    const title = task?.title.trim();
    if (!task || !title || !input.visible(task.threadId)) return [];
    const plan = input.planOf(task.threadId, input.workSince(task));
    return [{ botId: bot.id, threadId: task.threadId, task: title, ...(plan ? { plan: { done: plan.done, total: plan.total } } : {}) }];
  });
}
