import { Minus, Plus } from "lucide-react";

import { t } from "@/lib/i18n";
import { iconButton } from "./icon-button";

export function ZoomControls({ scale, onZoom, onFit }: { scale: number; onZoom: (factor: number) => void; onFit: () => void }) {
  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-xl border border-hairline/60 bg-panel p-1 shadow-sm">
      <button type="button" className={iconButton} aria-label={t("canvas.zoomOut")} onClick={() => onZoom(1 / 1.2)}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" className="min-w-12 rounded-md px-1 py-2 text-[12px] leading-4 tabular-nums text-ink-secondary hover:bg-control" aria-label={t("canvas.fit")} title={t("canvas.fitHint")} onClick={onFit}>{Math.round(scale * 100)}%</button>
      <button type="button" className={iconButton} aria-label={t("canvas.zoomIn")} onClick={() => onZoom(1.2)}><Plus size={16} aria-hidden="true" /></button>
    </div>
  );
}
