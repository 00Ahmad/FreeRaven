import type { OfficePlan } from "../../shared/office-work.ts";
import type { PlanReader } from "./input.ts";

/** Above what one read of the widest range asks for, so reading it again finds every plan still kept. */
export const PLANS_KEPT = 5_000;

/** Keeps the plans of ended work, which no longer change; work still open is read afresh every time. */
export function rememberEndedPlans(read: PlanReader, limit = PLANS_KEPT): PlanReader {
  const kept = new Map<string, OfficePlan | undefined>();
  return (threadId, from, until, botId) => {
    if (until === undefined) return read(threadId, from, until, botId);
    const key = JSON.stringify([threadId, from, until, botId]);
    const plan = kept.has(key) ? kept.get(key) : read(threadId, from, until, botId);
    kept.delete(key);
    kept.set(key, plan);
    if (kept.size > limit) kept.delete(kept.keys().next().value!);
    return plan;
  };
}
