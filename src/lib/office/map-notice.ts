import { useSyncExternalStore } from "react";

let current: string | null = null;
const listeners = new Set<() => void>();

function set(next: string | null): void {
  current = next;
  for (const listener of listeners) listener();
}

/** A short line the project map shows once, such as "Link copied". */
export const showMapNotice = (text: string): void => set(text);
export const clearMapNotice = (): void => set(null);

export function useMapNotice(): string | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}
