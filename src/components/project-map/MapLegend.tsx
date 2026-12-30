import { useId, useState } from "react";
import { Hourglass, Info } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { RowStatus } from "@/lib/office/status";
import { statusDot, statusLabel } from "../office/office-words";
import { EDGE_KINDS, EDGE_LOOK } from "./edge-look";

const STATUSES: readonly RowStatus[] = ["waiting", "working", "quiet", "needs-you", "failed", "done"];

/** What the dots and lines mean; on a narrow screen it folds behind a Key button so it doesn't cover the map. */
export function MapLegend() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div data-map-controls className="pointer-events-auto flex min-w-0 flex-col items-start gap-2">
      <button type="button" data-map-key aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className={cn("ui-button ui-button-sm h-8 bg-panel touch:min-h-10 md:hidden", open && "border-accent/40 text-accent-text")}>
        <Info size={14} aria-hidden="true" />{t("office.mapKey")}
      </button>
      <ul id={id} data-map-legend className={cn("min-w-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-hairline/60 bg-panel px-3 py-2 text-[12px] leading-4 text-ink-secondary md:flex", open ? "flex max-md:order-first" : "hidden")}>
        {STATUSES.map((status) => (
          <li key={status} data-legend-status={status} className="flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${statusDot(status)}`} />
            {statusLabel(status)}
          </li>
        ))}
        <li aria-hidden="true" className="h-3 w-px shrink-0 bg-hairline max-sm:hidden" />
        {EDGE_KINDS.map((kind) => (
          <li key={kind} data-legend-line={kind} className="flex items-center gap-2 whitespace-nowrap">
            <svg aria-hidden="true" width="26" height="8" className="shrink-0 rtl:-scale-x-100">
              <path d="M0 4H26" strokeWidth={EDGE_LOOK[kind].width} strokeDasharray={EDGE_LOOK[kind].dash} className={EDGE_LOOK[kind].line} />
            </svg>
            {kind === "holding" && <Hourglass size={12} aria-hidden="true" className="-ms-1 shrink-0 text-warning" />}
            {t(EDGE_LOOK[kind].label)}
          </li>
        ))}
      </ul>
    </div>
  );
}
