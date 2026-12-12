import { useSyncExternalStore } from "react";

let current: string | null = null;
const listeners = new Set<() => void>();

/** The bot whose code studio (chat on the left, editor on the right) is open, if any. */
export function openCodeStudio(botId: string | null): void {
  if (current === botId) return;
  current = botId;
  for (const listener of listeners) listener();
}

export function useCodeStudio(): string | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}
