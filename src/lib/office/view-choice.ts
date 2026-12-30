import { useSyncExternalStore } from "react";

import { OFFICE_RANGES, type OfficeRange } from "../../../shared/office-work";

export const OFFICE_VIEW_KEY = "fr-office-view";

export type WorkLayout = "list" | "board";

export interface OfficeChoice {
  /** A department's key ("" is General), `null` for all of them, or undefined until the person picks. */
  department?: string | null;
  range: OfficeRange;
  layout: WorkLayout;
  showFinished: boolean;
  showFiles: boolean;
  /** The project map marks each goal's chain down to its first stuck task. */
  showBlocking: boolean;
  goalId: string | null;
  /** The row open in the details panel. */
  taskId: string | null;
}

const DEFAULTS: OfficeChoice = { range: "today", layout: "list", showFinished: false, showFiles: false, showBlocking: false, goalId: null, taskId: null };

/** What the browser keeps between visits; a goal and an open task belong to one visit. */
export function parseOfficeChoice(saved: string | null): OfficeChoice {
  let value: unknown;
  try { value = JSON.parse(saved ?? "null"); } catch { return DEFAULTS; }
  if (typeof value !== "object" || value === null) return DEFAULTS;
  const { department, range, layout, showFinished, showFiles, showBlocking } = value as Record<string, unknown>;
  return {
    ...DEFAULTS,
    ...(typeof department === "string" || department === null ? { department } : {}),
    range: OFFICE_RANGES.find((each) => each === range) ?? DEFAULTS.range,
    layout: layout === "board" ? "board" : "list",
    showFinished: showFinished === true,
    showFiles: showFiles === true,
    showBlocking: showBlocking === true,
  };
}

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function read(): OfficeChoice {
  try { return parseOfficeChoice(storage()?.getItem(OFFICE_VIEW_KEY) ?? null); } catch { return DEFAULTS; }
}

let current: OfficeChoice | undefined;
const listeners = new Set<() => void>();

export const officeChoice = (): OfficeChoice => (current ??= read());

/** Another department starts with all of its goals and no open task. */
export function chooseOffice(patch: Partial<OfficeChoice>): void {
  const before = officeChoice();
  const moved = "department" in patch && patch.department !== before.department;
  current = { ...before, ...(moved ? { goalId: null, taskId: null } : {}), ...patch };
  const { goalId: _goal, taskId: _task, ...kept } = current;
  try { storage()?.setItem(OFFICE_VIEW_KEY, JSON.stringify(kept)); } catch { /* A full or blocked store keeps the choice for this window. */ }
  for (const listener of listeners) listener();
}

export function forgetOfficeChoice(): void {
  current = undefined;
  for (const listener of listeners) listener();
}

export function useOfficeChoice(): OfficeChoice {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, officeChoice, officeChoice);
}
