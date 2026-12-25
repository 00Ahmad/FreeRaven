import { Minus, Plus } from "lucide-react";

import { t } from "@/lib/i18n";

export const ZOOM_STEP = 1.2;

export function MapZoom({ scale, onZoom, onFit }: { scale: number; onZoom: (factor: number) => void; onFit: () => void }) {
  return (
    <div data-map-controls data-map-zoom className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-xl border border-hairline/60 bg-panel p-0.5">
      <button type="button" className="ui-icon-button" aria-label={t("canvas.zoomOut")} title={t("canvas.zoomOut")} onClick={() => onZoom(1 / ZOOM_STEP)}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" data-map-fit className="h-8 min-w-12 rounded-lg px-1 text-[12px] leading-4 tabular-nums text-ink-secondary hover:bg-ink/[0.06] hover:text-ink" aria-label={t("office.mapFit")} title={t("office.mapFit")} onClick={onFit}>{Math.round(scale * 100)}%</button>
      <button type="button" className="ui-icon-button" aria-label={t("canvas.zoomIn")} title={t("canvas.zoomIn")} onClick={() => onZoom(ZOOM_STEP)}><Plus size={16} aria-hidden="true" /></button>
    </div>
  );
}
