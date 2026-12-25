import type { OfficePlan } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import type { RowStatus } from "@/lib/office/status";
import { currentStep } from "@/lib/office/status";
import type { LocaleKey } from "@/locales";
import { STATE_DOT, stateLabel } from "../work/work-words";

const COUNTS = {
  goals: ["office.goalsOne", "office.goals"],
  openGoals: ["office.openGoalsOne", "office.openGoals"],
  needsYou: ["office.needsYouOne", "office.needsYouMany"],
  holding: ["office.holdingOne", "office.holding"],
  moreGoals: ["office.moreGoalsOne", "office.moreGoals"],
} as const satisfies Record<string, readonly [LocaleKey, LocaleKey]>;

export const countOf = (what: keyof typeof COUNTS, count: number): string => t(COUNTS[what][count === 1 ? 0 : 1], { count });

/** "Quiet 12 min" when the length of the silence is known, else the state's own word. */
export function statusLabel(status: RowStatus, silentMs?: number): string {
  if (status !== "quiet") return stateLabel(status);
  if (silentMs === undefined) return t("office.quiet");
  const minutes = Math.floor(silentMs / 60_000);
  return minutes < 120 ? t("office.quietMinutes", { count: minutes }) : t("office.quietHours", { count: Math.floor(minutes / 60) });
}

export const statusDot = (status: RowStatus): string => status === "quiet" ? "bg-warning" : STATE_DOT[status];

export function stepLine(plan: OfficePlan | undefined): string | undefined {
  const step = currentStep(plan);
  return step && t("office.stepNow", step);
}
