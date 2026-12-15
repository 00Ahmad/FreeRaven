import type { LocaleKey } from "@/locales";

export type DotState = "done" | "todo" | "busy" | "skipped";
export type DotGlyph = "check" | "busy" | "skipped" | number;

export function dotGlyph(state: DotState, index: number): DotGlyph {
  if (state === "done") return "check";
  if (state === "busy") return "busy";
  if (state === "skipped") return "skipped";
  return index + 1;
}

export function dotStatusKey(state: DotState): LocaleKey {
  if (state === "done") return "cloudSetup.stepDone";
  if (state === "skipped") return "cloudSetup.skipped";
  return "cloudSetup.stepTodo";
}

export function stepProgress(ids: readonly string[], current: string | null): { current: number; total: number } | null {
  const at = current === null ? -1 : ids.indexOf(current);
  return at === -1 ? null : { current: at + 1, total: ids.length };
}
