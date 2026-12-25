import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { MapNode, ProjectMapLayout } from "@/lib/office/project-map-layout";
import { fitMap, reveal, zoomBy } from "@/lib/office/project-map-view";
import type { Point, View } from "@/lib/team-canvas";

interface Size { width: number; height: number }
const UNSEEN: Size = { width: 0, height: 0 };
const PINCH = 0.006;
const LINE_HEIGHT = 16;

function coveredSides(canvas: HTMLElement): { left: number; right: number } {
  const panel = document.querySelector<HTMLElement>("[data-task-panel]");
  const width = panel && getComputedStyle(panel).position === "absolute" ? panel.offsetWidth : 0;
  return getComputedStyle(canvas).direction === "rtl" ? { left: width, right: 0 } : { left: 0, right: width };
}

export function useMapView(canvas: RefObject<HTMLDivElement | null>, map: ProjectMapLayout, fitKey: string, picked: MapNode | undefined, panelOpen: boolean) {
  const [view, setView] = useState<View>({ x: 20, y: 20, scale: 1 });
  const [size, setSize] = useState<Size>(UNSEEN);
  const seen = size.width > 0 && size.height > 0;
  const latest = useRef({ map, size, picked });
  latest.current = { map, size, picked };
  const movedByHand = useRef(false);

  const fit = useCallback(() => {
    movedByHand.current = false;
    if (latest.current.size.width) setView(fitMap(latest.current.map.frames, latest.current.size));
  }, []);
  const panBy = useCallback((by: Point) => {
    movedByHand.current = true;
    setView((shown) => ({ ...shown, x: shown.x + by.x, y: shown.y + by.y }));
  }, []);
  const zoom = useCallback((factor: number, at?: Point) => {
    const { width, height } = latest.current.size;
    movedByHand.current = true;
    setView((shown) => zoomBy(shown, factor, at ?? { x: width / 2, y: height / 2 }));
  }, []);
  const show = useCallback((node: MapNode) => {
    if (canvas.current && latest.current.size.width) {
      const covered = coveredSides(canvas.current);
      setView((shown) => reveal(shown, node, latest.current.size, covered));
    }
  }, [canvas]);

  const measure = useCallback(() => {
    if (!canvas.current) return;
    const { width, height } = canvas.current.getBoundingClientRect();
    setSize((was) => was.width === width && was.height === height ? was : { width, height });
  }, [canvas]);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [canvas, measure]);
  useLayoutEffect(measure, [measure, panelOpen]);

  useLayoutEffect(() => { fit(); }, [fit, fitKey, seen]);
  useLayoutEffect(() => { if (!movedByHand.current) fit(); }, [fit, size, panelOpen]);
  const pickedId = picked?.id;
  useLayoutEffect(() => {
    if (pickedId !== undefined && latest.current.picked) show(latest.current.picked);
  }, [show, pickedId, size, panelOpen, fitKey]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        zoom(Math.exp(-event.deltaY * PINCH), { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      } else {
        const unit = event.deltaMode === 1 ? LINE_HEIGHT : event.deltaMode === 2 ? bounds.height : 1;
        panBy({ x: -event.deltaX * unit, y: -event.deltaY * unit });
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [canvas, panBy, zoom]);

  return { view, fit, zoom, panBy, show };
}
