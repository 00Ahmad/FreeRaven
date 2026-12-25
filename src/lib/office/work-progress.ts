import type { OfficePlan, OfficeRowState } from "../../../shared/office-work";

export interface Progress {
  done: number;
  total: number;
}

const endedWell = (state: OfficeRowState): boolean => state === "done";

export function workProgress(state: OfficeRowState, plan: Progress | undefined): Progress | undefined {
  if (!plan || plan.total <= 0) return undefined;
  return { done: endedWell(state) ? plan.total : plan.done, total: plan.total };
}

export function workPlan(state: OfficeRowState, plan: OfficePlan | undefined): OfficePlan | undefined {
  const progress = workProgress(state, plan);
  if (!plan || !progress) return undefined;
  return endedWell(state) ? { ...progress, steps: plan.steps.map((step) => ({ ...step, state: "done" })) } : plan;
}

export function goalCompletion(goal: { state: OfficeRowState; plan?: Progress }, tasks: Progress): Progress {
  const progress = workProgress(goal.state, goal.plan) ?? tasks;
  return endedWell(goal.state) ? { done: progress.total, total: progress.total } : progress;
}
