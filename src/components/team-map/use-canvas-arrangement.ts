import { useEffect, useRef, useState } from "react";

import { parseBotOrders, parsePositions, type Point } from "@/lib/team-canvas";
import { api } from "@/state/store";

type Positions = Record<string, Point>;
type Orders = Record<string, string[]>;

const pick = (positions: Positions, keys: readonly string[]): Positions =>
  Object.fromEntries(keys.filter((key) => Object.hasOwn(positions, key)).map((key) => [key, positions[key]]));

/** Where this person keeps the departments and in what order their bots stand. Keyed to the workspace's identity, so
 * switching hosted workspaces never shares a layout. */
export function useCanvasArrangement() {
  const storageKey = useRef<string | null>(null);
  const [positions, setPositions] = useState<Positions>({});
  const [orders, setOrders] = useState<Orders>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    void api("/.well-known/freeraven/environment", { signal: AbortSignal.timeout(5_000) }).then((environment) => {
      if (!active || typeof environment.environmentId !== "string") return;
      storageKey.current = `fr-team-canvas:${environment.environmentId}`;
      try {
        const saved = parsePositions(localStorage.getItem(storageKey.current));
        setPositions((previous) => ({ ...saved, ...previous }));
        setOrders(parseBotOrders(localStorage.getItem(`${storageKey.current}:bot-order`)));
      } catch {}
    }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  const store = (suffix: string, value: object) => {
    if (!storageKey.current) return;
    try { localStorage.setItem(`${storageKey.current}${suffix}`, JSON.stringify(value)); } catch {}
  };
  return {
    positions, orders, loaded,
    /** Moves departments on screen only, as while dragging. */
    showPositions: setPositions,
    /** `departments`: every department that still exists; a place kept for any other is forgotten. */
    savePositions: (next: Positions, departments: readonly string[]) => { setPositions(next); store("", pick(next, departments)); },
    orderOf: (key: string): string[] => (Object.hasOwn(orders, key) ? orders[key] : []),
    saveOrder: (key: string, botIds: string[]) => {
      const next = { ...orders, [key]: botIds };
      setOrders(next);
      store(":bot-order", next);
    },
  };
}
