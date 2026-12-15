import { useSyncExternalStore } from "react";

export type NewBotSheetRequest = { section?: string };

let current: NewBotSheetRequest | null = null;
const listeners = new Set<() => void>();

function set(next: NewBotSheetRequest | null): void {
  current = next;
  for (const listener of listeners) listener();
}

export function openNewBotSheet(request: NewBotSheetRequest = {}): void {
  set(request);
}

export function closeNewBotSheet(): void {
  if (current !== null) set(null);
}

export function useNewBotSheet(): NewBotSheetRequest | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}
