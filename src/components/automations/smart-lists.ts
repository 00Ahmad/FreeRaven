import { automationStatus, type Automation } from "@/lib/automations";
import type { RoutineRun } from "@/lib/routines";

export type SmartList = "today" | "scheduled" | "events" | "paused";

export const SMART_LISTS: readonly SmartList[] = ["today", "scheduled", "events", "paused"];

function sameDay(at: number, now: number): boolean {
  const day = new Date(now);
  const when = new Date(at);
  return when.getFullYear() === day.getFullYear() && when.getMonth() === day.getMonth() && when.getDate() === day.getDate();
}

/** Whether an automation belongs in a smart list: due later today, on a schedule, started by an event, or paused. */
export function inSmartList(list: SmartList, automation: Automation, now = Date.now()): boolean {
  const paused = automationStatus(automation, now).state === "paused";
  switch (list) {
    case "today": return !paused && automation.nextRunAt !== null && sameDay(automation.nextRunAt, now);
    case "scheduled": return !paused && automation.kind === "schedule" && automation.enabled;
    case "events": return !paused && automation.kind !== "schedule";
    case "paused": return paused;
  }
}

export function smartListCounts(automations: readonly Automation[], now = Date.now()): Record<SmartList, number> {
  const counts: Record<SmartList, number> = { today: 0, scheduled: 0, events: 0, paused: 0 };
  for (const automation of automations) for (const list of SMART_LISTS) if (inSmartList(list, automation, now)) counts[list]++;
  return counts;
}

export interface RunLogEntry { automation: Automation; run: RoutineRun }

const runTime = (run: RoutineRun) => run.startedAt ?? run.scheduledFor ?? run.createdAt;

/** Every run of these automations, newest first; with `automationId`, only that automation's. */
export function runLog(automations: readonly Automation[], automationId?: string): RunLogEntry[] {
  return automations
    .filter((automation) => !automationId || automation.id === automationId)
    .flatMap((automation) => automation.runs.map((run) => ({ automation, run })))
    .sort((left, right) => runTime(right.run) - runTime(left.run));
}
