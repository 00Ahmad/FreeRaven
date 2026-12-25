import type { OfficeRowState } from "../../shared/office-work.ts";
import type { Assignment } from "../runtime/types.ts";

export function officeRowState(row: Pick<Assignment, "status">, activity: string | undefined): OfficeRowState {
  switch (row.status) {
    case "needs_input": return "needs-you";
    case "running": return activity === "waiting-on-you" ? "needs-you" : "working";
    case "resume": return "working";
    case "queued":
    case "waiting": return "waiting";
    case "completed": return "done";
    case "failed": return "failed";
    case "cancelled": return "stopped";
  }
}

export function openGoalState(states: readonly OfficeRowState[]): OfficeRowState {
  if (states.includes("needs-you")) return "needs-you";
  return states.includes("working") ? "working" : "waiting";
}
