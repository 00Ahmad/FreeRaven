import { clampScale } from "../map-viewport";
import type { View } from "../team-canvas";

export const MAP_VIEWS_KEY = "fr-map-views";
const MOST_KEPT = 40;

export type MapName = "team" | "project";

export const mapViewKey = (map: MapName, department: string | null): string => `${map}:${department ?? "*"}`;

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

const isView = (value: unknown): value is View =>
  typeof value === "object" && value !== null && ["x", "y", "scale"].every((field) => Number.isFinite((value as Record<string, unknown>)[field]))
  && (value as View).scale > 0;

/** What the browser kept: anything that is not a view is dropped. */
export function parseMapViews(saved: string | null): Record<string, View> {
  let value: unknown;
  try { value = JSON.parse(saved ?? "null"); } catch { return {}; }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, view]) => (isView(view) ? [[key, { x: view.x, y: view.y, scale: clampScale(view.scale) }]] : [])));
}

const saved = (): Record<string, View> => parseMapViews(storage()?.getItem(MAP_VIEWS_KEY) ?? null);

export const rememberedView = (key: string): View | undefined => saved()[key];

/** Keeps the view a person moved to for this map and department, or forgets it when `view` is null. The newest views are kept. */
export function rememberView(key: string, view: View | null): void {
  const { [key]: old, ...rest } = saved();
  if (view === null ? old === undefined : old?.x === view.x && old.y === view.y && old.scale === view.scale) return;
  const kept = view === null ? rest : Object.fromEntries([...Object.entries(rest).slice(-(MOST_KEPT - 1)), [key, view]]);
  try { storage()?.setItem(MAP_VIEWS_KEY, JSON.stringify(kept)); } catch { /* A full or blocked store keeps the map fitting as before. */ }
}
