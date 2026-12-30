import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { mapRoom, type MapNode, type ProjectMapLayout } from "@/lib/office/project-map-layout";
import type { Size } from "@/lib/team-canvas-pack";
import { fitMap, reveal } from "@/lib/office/project-map-view";
import { coveredSides } from "../map-viewport/MapViewport";
import { useMapViewport } from "../map-viewport/use-map-viewport";
import { useRememberedView } from "../map-viewport/use-remembered-view";

/** The room measured while no details panel takes part of it, so opening a card's details never moves a department. */
function useRoom(size: Size, panelOpen: boolean): Size | undefined {
  const measured = mapRoom(size);
  const [room, setRoom] = useState(measured);
  const differs = measured?.width !== room?.width || measured?.height !== room?.height;
  if (differs && (!panelOpen || room === undefined)) setRoom(measured);
  return room;
}

/** Lays the project map out for the room it is shown in, fits it while nobody moved it, and keeps the picked card in sight
 * beside the details panel. `pick` finds the picked card on the map. */
export function useMapView(build: (room: Size | undefined) => ProjectMapLayout, pick: (map: ProjectMapLayout) => MapNode | undefined, fitKey: string, panelOpen: boolean, memoryKey: string) {
  const viewer = useMapViewport({ x: 20, y: 20, scale: 1 });
  const { size } = viewer;
  const { width, height } = useRoom(size, panelOpen) ?? { width: 0, height: 0 };
  const map = useMemo(() => build(width > 0 ? { width, height } : undefined), [build, width, height]);
  const picked = pick(map);
  const latest = useRef({ map, picked, viewer });
  latest.current = { map, picked, viewer };
  const seen = size.width > 0 && size.height > 0;

  const fit = useCallback(() => {
    const { viewer: shown, map: drawn } = latest.current;
    if (shown.size.width) shown.move(fitMap(drawn.frames, shown.size), { byHand: false });
  }, []);
  const show = useCallback((node: MapNode, byHand?: boolean) => {
    const { viewer: shown } = latest.current;
    if (shown.region.current && shown.size.width) shown.move(reveal(shown.current(), node, shown.size, coveredSides(shown.region.current)), { byHand });
  }, []);

  const remembered = useRememberedView(viewer, memoryKey, () => latest.current.map.frames);
  const fitAgain = useCallback(() => { remembered.forget(); fit(); }, [fit, remembered]);

  useLayoutEffect(() => { latest.current.viewer.measure(); }, [panelOpen]);
  const arrivedAt = useRef<string | null>(null);
  useLayoutEffect(() => {
    const arriving = seen && arrivedAt.current !== memoryKey;
    if (seen) arrivedAt.current = memoryKey;
    if (!(arriving && remembered.restore())) fit();
  }, [fit, remembered, fitKey, seen, memoryKey]);
  useLayoutEffect(() => { if (!latest.current.viewer.movedByHand()) fit(); }, [fit, size, panelOpen]);
  const pickedId = picked?.id;
  useLayoutEffect(() => {
    if (pickedId !== undefined && latest.current.picked) show(latest.current.picked);
  }, [show, pickedId, size, panelOpen, fitKey]);

  return { map, picked, viewer, fit: fitAgain, show };
}
