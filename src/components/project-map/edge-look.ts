import type { MapLinkKind } from "@/lib/office/project-map-graph";
import type { LocaleKey } from "@/locales";

export const EDGE_LOOK: Record<MapLinkKind, { label: LocaleKey; line: string; arrow: string; dash?: string }> = {
  handed: { label: "office.handedTo", line: "stroke-ink-tertiary", arrow: "fill-ink-tertiary" },
  needed: { label: "office.neededBy", line: "stroke-accent", arrow: "fill-accent", dash: "6 5" },
  holding: { label: "office.holdingThings", line: "stroke-warning", arrow: "fill-warning", dash: "6 5" },
};
export const EDGE_KINDS: readonly MapLinkKind[] = ["handed", "needed", "holding"];
export const EDGE_WIDTH = 1.8;
