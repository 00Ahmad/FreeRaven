import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

export function setBotTalkOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const get = () => open;

export const useBotTalkOpen = (): boolean => useSyncExternalStore(subscribe, get, get);
