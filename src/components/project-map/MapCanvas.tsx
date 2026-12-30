import { useCallback, useMemo, useState, type FocusEvent, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { drawnIds } from "@/lib/map-viewport";
import { isFiltering, mapFindResult } from "@/lib/office/office-find";
import { useOfficeFilter } from "@/lib/office/office-find-store";
import { mapViewKey } from "@/lib/office/map-view-memory";
import type { MapFrameInput } from "@/lib/office/project-map-frames";
import { layoutProjectMap, type MapNode, type ProjectMapLayout, type ProjectMapOptions } from "@/lib/office/project-map-layout";
import type { Size } from "@/lib/team-canvas-pack";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { MapFindMarks, useMapFind, useMinimap } from "../map-viewport/map-find";
import { MapViewport } from "../map-viewport/MapViewport";
import { NoMatches } from "../office/OfficeFindBar";
import { MapEdges } from "./MapEdges";
import { MapFrame } from "./MapFrame";
import { MapLegend } from "./MapLegend";
import { useMapView } from "./use-map-view";

const rowIdOf = (node: MapNode): string | undefined =>
  node.kind === "task" || node.kind === "single" ? node.row.id : node.kind === "goal" ? node.lead?.id : undefined;

const nodesOf = (map: ProjectMapLayout): MapNode[] => map.frames.flatMap((frame) => frame.goals.flatMap((goal) => goal.nodes));

export interface MapCanvasProps {
  frames: readonly MapFrameInput[];
  options: Omit<ProjectMapOptions, "room">;
  now: number;
  department: string | null;
  fitKey: string;
  /** Shown above the legend. */
  note?: ReactNode;
}

export function MapCanvas({ frames, options, now, department, fitKey, note }: MapCanvasProps) {
  const { taskId } = useOfficeChoice();
  const [focusedId, setFocusedId] = useState<string>();
  const build = useCallback((room: Size | undefined) => layoutProjectMap(frames, { ...options, ...(room ? { room } : {}) }), [frames, options]);
  const pick = useCallback((map: ProjectMapLayout) => taskId === null ? undefined : nodesOf(map).find((node) => rowIdOf(node) === taskId), [taskId]);
  const { map, picked, viewer, fit, show } = useMapView(build, pick, fitKey, taskId !== null, mapViewKey("project", department));
  const nodes = useMemo(() => nodesOf(map), [map]);
  const boxes = useMemo(() => new Map(nodes.map((node) => [node.id, node] as const)), [nodes]);
  const filter = useOfficeFilter(department);
  const filtering = isFiltering(filter);
  const ids = useMemo(() => nodes.map((node) => node.id), [nodes]);
  const { kept, steps } = useMemo(() => mapFindResult(filter, nodes), [nodes, filter]);
  const matched = useMemo(() => steps.map((node) => node.id), [steps]);
  const keptIds = useMemo(() => kept.map((node) => node.id), [kept]);
  const marks = useMapFind({ all: ids, kept: keptIds, steps: matched, filtering }, (id) => {
    const node = boxes.get(id);
    if (node) show(node, true);
  });
  const stepped = marks.current;
  const minimap = useMinimap(map.frames, boxes, marks);
  const drawn = useMemo(() => drawnIds(boxes, viewer.view, viewer.size, new Set([picked?.id, focusedId, stepped].filter((id) => id !== undefined))),
    [boxes, viewer.view, viewer.size, picked?.id, focusedId, stepped]);

  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const id = event.target.dataset.mapNode;
    if (id === undefined) return;
    setFocusedId(id);
    const node = event.target.matches(":focus-visible") && nodes.find((each) => each.id === id);
    if (node) show(node);
  };

  return (
    <MapViewport viewer={viewer} label={t("office.projectMap")} data-project-map onFit={fit} fitLabel={t("office.mapFit")} onFocus={onFocus}
      worldProps={{ "data-map-world": true, style: { width: map.width, height: map.height } }} footer={<div className="flex min-w-0 flex-col items-start gap-2">{note}<MapLegend /></div>} minimap={minimap}
      overlay={filtering && kept.length === 0 && <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-4"><NoMatches department={department} floating /></div>}>
      <MapFindMarks marks={marks}>
        {map.frames.map((frame) => <MapFrame key={frame.key} frame={frame} now={now} pickedId={picked?.id} drawn={drawn} />)}
      </MapFindMarks>
      <MapEdges map={map} />
    </MapViewport>
  );
}
