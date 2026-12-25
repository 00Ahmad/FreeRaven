import type { OfficePlan, OfficeRowState, OfficeWorkRow } from "../../../shared/office-work";

export const QUIET_AFTER_MS = 10 * 60_000;

/** A row's state as the person reads it: a working row whose turn shows no activity is quiet. */
export type RowStatus = OfficeRowState | "quiet";

export function quietMs(row: Pick<OfficeWorkRow, "state" | "lastActivityAt">, now: number): number | undefined {
  if (row.state !== "working" || row.lastActivityAt === undefined) return undefined;
  const silent = now - row.lastActivityAt;
  return silent >= QUIET_AFTER_MS ? silent : undefined;
}

export const rowStatus = (row: Pick<OfficeWorkRow, "state" | "lastActivityAt">, now: number): RowStatus =>
  quietMs(row, now) === undefined ? row.state : "quiet";

const OPEN: ReadonlySet<OfficeRowState> = new Set(["needs-you", "working", "waiting"]);
export const isOpenRow = (row: Pick<OfficeWorkRow, "state">): boolean => OPEN.has(row.state);

/** A failed row that was sent again is history: the row that replaced it speaks for the work. */
export const isCurrentRow = (row: Pick<OfficeWorkRow, "replacedBy">): boolean => row.replacedBy === undefined;

const ATTENTION: ReadonlySet<RowStatus> = new Set(["needs-you", "failed", "quiet"]);
export const needsAttention = (row: OfficeWorkRow, now: number): boolean => isCurrentRow(row) && ATTENTION.has(rowStatus(row, now));

/** The step the bot is on: the one marked under way, else the first one left; undefined once every step is done. */
export function currentStep(plan: OfficePlan | undefined): { step: number; total: number; text: string } | undefined {
  if (!plan) return undefined;
  const doing = plan.steps.findIndex((step) => step.state === "doing");
  const index = doing >= 0 ? doing : plan.steps.findIndex((step) => step.state === "todo");
  return index < 0 ? undefined : { step: index + 1, total: plan.total, text: plan.steps[index]!.text };
}
