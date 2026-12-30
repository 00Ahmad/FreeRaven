import { useSyncExternalStore } from "react";
import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { ZOOM_STEP } from "@/lib/map-viewport";
import type { MapViewer } from "./use-map-viewport";

const BUTTON = "ui-icon-button touch:size-11 touch:min-h-11";

export function ZoomControls({ viewer, onZoom, onFit, fitLabel, fitTitle }: {
  viewer: Pick<MapViewer, "subscribe" | "current">;
  onZoom: (factor: number) => void;
  onFit: () => void;
  fitLabel: string;
  fitTitle?: string;
}) {
  const shownScale = () => viewer.current().scale;
  const scale = useSyncExternalStore(viewer.subscribe, shownScale, shownScale);
  return (
    <div data-map-controls data-map-zoom className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-xl border border-hairline/60 bg-panel p-0.5 shadow-sm">
      <button type="button" className={BUTTON} aria-label={t("canvas.zoomOut")} title={t("canvas.zoomOut")} onClick={() => onZoom(1 / ZOOM_STEP)}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" data-map-fit aria-label={fitLabel} title={fitTitle ?? fitLabel} onClick={onFit}
        className={cn("h-8 min-w-12 rounded-lg px-1 text-[12px] leading-4 tabular-nums text-ink-secondary hover:bg-ink/[0.06] hover:text-ink touch:h-11 touch:min-w-14",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent")}>{Math.round(scale * 100)}%</button>
      <button type="button" className={BUTTON} aria-label={t("canvas.zoomIn")} title={t("canvas.zoomIn")} onClick={() => onZoom(ZOOM_STEP)}><Plus size={16} aria-hidden="true" /></button>
    </div>
  );
}
