import { useRef, type FocusEvent, type KeyboardEvent } from "react";

import { t } from "@/lib/i18n";
import type { MapNode, ProjectMapLayout } from "@/lib/office/project-map-layout";
import { panForKey } from "@/lib/office/project-map-view";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { MapEdges } from "./MapEdges";
import { MapFrame } from "./MapFrame";
import { MapLegend } from "./MapLegend";
import { MapZoom, ZOOM_STEP } from "./MapZoom";
import { useDragPan } from "./use-drag-pan";
import { useMapView } from "./use-map-view";

const DOTS = "radial-gradient(circle, color-mix(in srgb, var(--color-ink-secondary) 18%, transparent) 1px, transparent 1px)";
const DOT_GAP = 24;

const isPicked = (node: MapNode, taskId: string | null): boolean =>
  taskId !== null && (node.kind === "task" ? node.row.id : node.kind === "goal" ? node.lead?.id : undefined) === taskId;

export function MapCanvas({ map, now, fitKey }: { map: ProjectMapLayout; now: number; fitKey: string }) {
  const canvas = useRef<HTMLDivElement>(null);
  const { taskId } = useOfficeChoice();
  const nodes = map.frames.flatMap((frame) => frame.goals.flatMap((goal) => goal.nodes));
  const picked = nodes.find((node) => isPicked(node, taskId));
  const { view, fit, zoom, panBy, show } = useMapView(canvas, map, fitKey, picked, taskId !== null);
  const drag = useDragPan(panBy);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const pan = panForKey(event.key);
    if (pan) panBy(pan);
    else if (event.key === "+" || event.key === "=") zoom(ZOOM_STEP);
    else if (event.key === "-") zoom(1 / ZOOM_STEP);
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
  };
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const id = event.target.dataset.mapNode;
    const node = id !== undefined && event.target.matches(":focus-visible") && nodes.find((each) => each.id === id);
    if (node) show(node);
  };

  return (
    <div ref={canvas} role="region" aria-label={t("office.projectMap")} tabIndex={0} data-project-map {...drag} onKeyDown={onKeyDown} onFocus={onFocus}
      className="relative isolate min-h-0 flex-1 touch-none select-none overflow-clip focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      style={{ backgroundImage: DOTS, backgroundSize: `${DOT_GAP * view.scale}px ${DOT_GAP * view.scale}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <div data-map-world className="absolute left-0 top-0 origin-top-left" style={{ width: map.width, height: map.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        {map.frames.map((frame) => <MapFrame key={frame.key} frame={frame} now={now} pickedId={picked?.id} />)}
        <MapEdges map={map} />
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-end justify-between gap-3">
        <MapLegend />
        <MapZoom scale={view.scale} onZoom={zoom} onFit={fit} />
      </div>
    </div>
  );
}
