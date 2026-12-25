import { t } from "@/lib/i18n";
import { EDGE_KINDS, EDGE_LOOK, EDGE_WIDTH } from "./edge-look";

export function MapLegend() {
  return (
    <ul data-map-controls data-map-legend className="pointer-events-auto flex min-w-0 flex-wrap gap-x-4 gap-y-1 rounded-xl border border-hairline/60 bg-panel px-3 py-2 text-[12px] leading-4 text-ink-secondary">
      {EDGE_KINDS.map((kind) => (
        <li key={kind} className="flex items-center gap-2 whitespace-nowrap">
          <svg aria-hidden="true" width="26" height="8" className="shrink-0 rtl:-scale-x-100">
            <path d="M0 4H26" strokeWidth={EDGE_WIDTH} strokeDasharray={EDGE_LOOK[kind].dash} className={EDGE_LOOK[kind].line} />
          </svg>
          {t(EDGE_LOOK[kind].label)}
        </li>
      ))}
    </ul>
  );
}
