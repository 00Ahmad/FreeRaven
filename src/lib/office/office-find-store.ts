import { useMemo, useSyncExternalStore } from "react";

import { STATUS_CHIPS, type OfficeFilter, type StatusChip } from "./office-find";

export const OFFICE_FILTERS_KEY = "fr-office-filters";

export interface FindState {
  query: string;
  /** Which match the maps show, before counting round. */
  cursor: number;
  /** The picked chips per department key; "*" is every department. */
  chips: Readonly<Record<string, readonly StatusChip[]>>;
  /** How many matches the view on screen has, or null while it reports none. */
  found: number | null;
}

const departmentKey = (department: string | null): string => department ?? "*";

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

/** What the browser kept: chips it doesn't know are dropped. */
export function parseOfficeFilters(saved: string | null): Record<string, StatusChip[]> {
  let value: unknown;
  try { value = JSON.parse(saved ?? "null"); } catch { return {}; }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, chips]) => {
    if (!Array.isArray(chips)) return [];
    const known = STATUS_CHIPS.filter((chip) => chips.includes(chip));
    return known.length ? [[key, known]] : [];
  }));
}

let state: FindState | undefined;
const listeners = new Set<() => void>();
export const officeFind = (): FindState => (state ??= { query: "", cursor: 0, chips: parseOfficeFilters(storage()?.getItem(OFFICE_FILTERS_KEY) ?? null), found: null });

function update(patch: Partial<FindState>): void {
  state = { ...officeFind(), ...patch };
  for (const listener of listeners) listener();
}

export function setFindQuery(query: string): void {
  if (query !== officeFind().query) update({ query, cursor: 0 });
}

export const stepFind = (delta: number): void => update({ cursor: officeFind().cursor + delta });

export function reportFound(found: number | null): void {
  if (found !== officeFind().found) update({ found });
}

export function setChips(department: string | null, chips: readonly StatusChip[]): void {
  const { [departmentKey(department)]: _old, ...rest } = officeFind().chips;
  const next = chips.length ? { ...rest, [departmentKey(department)]: chips } : rest;
  update({ chips: next, cursor: 0 });
  try { storage()?.setItem(OFFICE_FILTERS_KEY, JSON.stringify(next)); } catch { /* A full or blocked store keeps the chips for this window. */ }
}

export function forgetOfficeFind(): void {
  state = undefined;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function useOfficeFind(): FindState {
  return useSyncExternalStore(subscribe, officeFind, officeFind);
}

const NO_CHIPS: readonly StatusChip[] = [];

/** The words being looked for and the chips picked for this department. */
export function useOfficeFilter(department: string | null): OfficeFilter {
  const { query, chips } = useOfficeFind();
  const picked = chips[departmentKey(department)] ?? NO_CHIPS;
  return useMemo(() => ({ query, chips: picked }), [query, picked]);
}
