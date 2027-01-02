import { activeLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import type { WorkflowListItem, WorkflowRunSummary } from "@/lib/workflows";
import type { StartBox, Workflow, WorkflowSchedule } from "../../../shared/workflows/format";
import type { WorkflowBoxState, WorkflowRunStatus } from "../../../shared/workflows/run";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export function weekdayNames(style: "short" | "narrow" = "short"): string[] {
  const format = new Intl.DateTimeFormat(activeLocale(), { weekday: style, timeZone: "UTC" });
  return WEEKDAYS.map((day) => format.format(new Date(Date.UTC(2023, 0, 1 + day))));
}

export function scheduleLine(schedule: WorkflowSchedule): string {
  const days = [...new Set(schedule.days)].sort((a, b) => a - b);
  const names = weekdayNames();
  const when = days.length === 7 ? t("workflows.schedule.everyDay")
    : days.join() === "1,2,3,4,5" ? t("workflows.schedule.weekdays")
      : days.map((day) => names[day]).join(", ");
  return t("workflows.schedule.line", { days: when, time: schedule.time });
}

export const startOf = (workflow: Workflow): StartBox | undefined =>
  workflow.graph.boxes.find((box): box is StartBox => box.kind === "start");

export function startsLine(workflow: Workflow): string {
  const start = startOf(workflow);
  if (!start) return t("workflows.starts.none");
  const parts = [
    ...(start.runButton ? [t("workflows.starts.button")] : []),
    ...(start.schedule ? [workflow.on ? scheduleLine(start.schedule) : t("workflows.starts.scheduleOff")] : []),
  ];
  return parts.length ? parts.join(" · ") : t("workflows.starts.none");
}

export function runStatusLabel(status: WorkflowRunStatus): string {
  return t(`workflows.run.status.${status}`);
}

export function boxStateLabel(state: WorkflowBoxState): string {
  return t(`workflows.box.state.${state === "needs-you" ? "needsYou" : state}`);
}

export const STATE_TONE: Record<WorkflowBoxState | WorkflowRunStatus, string> = {
  waiting: "text-ink-tertiary", running: "text-ink", "needs-you": "text-warning", done: "text-success",
  failed: "text-danger", skipped: "text-ink-tertiary", stopped: "text-ink-secondary",
};

export function lastRunLine(run: WorkflowRunSummary | undefined, now = Date.now()): string {
  if (!run) return t("workflows.lastRun.never");
  if (run.status === "running") return t("workflows.lastRun.running");
  return t("workflows.lastRun.ended", { status: runStatusLabel(run.status), time: localizedRelativeTime(run.finishedAt ?? run.startedAt, activeLocale(), now) });
}

export function agentLine(item: Pick<WorkflowListItem, "agentName">): string {
  return item.agentName ? t("workflows.runsAs", { name: item.agentName }) : t("workflows.needsAgent");
}

export function localTimeZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}
