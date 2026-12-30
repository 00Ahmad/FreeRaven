import type { MapEdgeKind } from "@/lib/office/project-map-layout";
import type { LocaleKey } from "@/locales";

export const EDGE_WIDTH = 1.8;

export const EDGE_LOOK: Record<MapEdgeKind, { label: LocaleKey; line: string; arrow: string; dash?: string; width: number }> = {
  handed: { label: "office.handedTo", line: "stroke-ink-tertiary", arrow: "fill-ink-tertiary", width: EDGE_WIDTH },
  needed: { label: "office.neededBy", line: "stroke-accent", arrow: "fill-accent", dash: "6 5", width: EDGE_WIDTH },
  holding: { label: "office.holdingThings", line: "stroke-warning", arrow: "fill-warning", dash: "2 4", width: EDGE_WIDTH },
  blocking: { label: "office.blockingLine", line: "stroke-warning", arrow: "fill-warning", width: 3.2 },
};
export const EDGE_KINDS: readonly MapEdgeKind[] = ["handed", "needed", "holding", "blocking"];

/** A card on a goal's blocking chain. */
export const BLOCKING_CARD = "border-warning ring-1 ring-warning/60 hover:border-warning";
