import { useMemo, useSyncExternalStore, type PointerEvent } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { centredOn, minimapLayout, shownRect, type Box } from "@/lib/map-viewport";
import type { MapViewer } from "./use-map-viewport";

const ROOM = { width: 160, height: 112 };

export interface MinimapItem extends Box {
  id: string;
  mark?: "dim" | "current";
}

export interface MinimapContent {
  /** The departments or teams, drawn as outlines; they set what the minimap covers. */
  frames: readonly Box[];
  items: readonly MinimapItem[];
}

/** The whole map small, with the part on screen outlined: press or drag on it to move there. */
export function Minimap({ viewer, frames, items }: MinimapContent & { viewer: Pick<MapViewer, "subscribe" | "current" | "move" | "settle" | "size"> }) {
  const view = useSyncExternalStore(viewer.subscribe, viewer.current, viewer.current);
  const layout = useMemo(() => minimapLayout(frames.length ? frames : items, ROOM), [frames, items]);
  if (!layout || !viewer.size.width) return null;
  const { bounds } = layout;
  const shown = shownRect(view, viewer.size);

  const goTo = (event: PointerEvent<SVGSVGElement>, live: boolean) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = { x: bounds.x + (event.clientX - box.left) / layout.scale, y: bounds.y + (event.clientY - box.top) / layout.scale };
    viewer.move(centredOn(viewer.current(), at, viewer.size), { byHand: true, live });
  };
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    goTo(event, true);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) goTo(event, true);
  };
  const onPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    viewer.settle();
  };

  return (
    <div data-map-controls data-map-minimap aria-hidden="true" title={t("office.minimap.hint")}
      className="pointer-events-auto shrink-0 rounded-xl border border-hairline/60 bg-panel p-1 shadow-sm max-sm:hidden">
      <svg width={layout.width} height={layout.height} viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        className="block cursor-pointer touch-none rounded-lg bg-inset"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        {frames.map((frame, index) => (
          <rect key={index} x={frame.x} y={frame.y} width={frame.width} height={frame.height} rx={16}
            className="fill-ink/[0.03] stroke-ink-tertiary/50" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {items.map((item) => (
          <rect key={item.id} data-minimap-item={item.id} data-find={item.mark} x={item.x} y={item.y} width={item.width} height={item.height} rx={10}
            className={cn(item.mark === "current" ? "fill-accent" : "fill-ink-secondary", item.mark === "dim" ? "opacity-15" : item.mark !== "current" && "opacity-50")} />
        ))}
        <rect data-minimap-view x={shown.x} y={shown.y} width={shown.width} height={shown.height} rx={8}
          className="fill-accent/10 stroke-accent" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
