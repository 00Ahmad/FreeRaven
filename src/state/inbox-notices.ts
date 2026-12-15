import { useSyncExternalStore } from "react";

type Docked = { slot: HTMLElement | null; waiting: boolean; sources: string };

let value: Docked = { slot: null, waiting: false, sources: "" };
const listeners = new Set<() => void>();
const set = (next: Partial<Docked>) => {
  if (Object.entries(next).every(([key, one]) => value[key as keyof Docked] === one)) return;
  value = { ...value, ...next };
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const get = () => value;

/** The open Inbox's "From FreeRaven" list, where FreeRaven's notices are drawn; null while the Inbox is closed. */
export const setNoticeSlot = (slot: HTMLElement | null): void => set({ slot });
export const useNoticeSlot = (): HTMLElement | null => useSyncExternalStore(subscribe, () => get().slot, () => null);

const waitingFrom = new Set<string>();

/** Something from `source` is waiting in the Inbox: its row wears a dot and its "From FreeRaven" heading shows while any
 * source waits. */
export const setNoticeWaiting = (waiting: boolean, source = "notices"): void => {
  if (waiting) waitingFrom.add(source);
  else waitingFrom.delete(source);
  set({ waiting: waitingFrom.size > 0, sources: [...waitingFrom].sort().join("\n") });
};
export const useNoticeWaiting = (): boolean => useSyncExternalStore(subscribe, () => get().waiting, () => false);
/** Whether `source` has something waiting in the Inbox. */
export const useNoticeWaitingFrom = (source: string): boolean =>
  useSyncExternalStore(subscribe, () => get().sources.split("\n").includes(source), () => false);
