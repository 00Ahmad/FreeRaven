import { useId, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { MapNode } from "@/lib/office/project-map-layout";
import { FIND_MARK_CLASS, useFindMark } from "../map-viewport/map-find";
import { useMapDetail } from "../map-viewport/MapViewport";

export function NodeButton({ node, picked = false, description, onClick, className, below, actions, children }: {
  node: MapNode;
  picked?: boolean;
  description?: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  below?: ReactNode;
  /** Shown above the card while it is hovered, focused or picked. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const mark = useFindMark(node.id);
  return (
    <div data-find={mark} className={cn("group/node absolute z-[2] hover:z-[3] focus-within:z-[3]", mark && FIND_MARK_CLASS[mark])} style={{ left: node.x, top: node.y, width: node.width }}>
      <button type="button" data-map-node={node.id} data-node-kind={node.kind} aria-current={picked || undefined} aria-describedby={description ? id : undefined} onClick={onClick} style={{ height: node.height }}
        className={cn("block w-full rounded-xl border border-hairline/60 bg-card px-3 text-start transition-colors duration-[120ms] hover:border-ink-tertiary motion-reduce:transition-none", className, picked && "border-accent ring-1 ring-accent hover:border-accent")}>
        {children}
      </button>
      {actions && (
        <div data-map-actions className={cn(
          "pointer-events-none absolute bottom-full end-0 flex max-w-[calc(100%+48px)] translate-y-1 flex-wrap items-center justify-end gap-1 rounded-lg border border-hairline/60 bg-panel p-1 opacity-0 shadow-md transition-opacity duration-[120ms] motion-reduce:transition-none touch:[&_button]:min-h-10",
          "group-hover/node:pointer-events-auto group-hover/node:opacity-100 group-focus-within/node:pointer-events-auto group-focus-within/node:opacity-100 touch:pointer-events-auto touch:opacity-100",
          picked && "pointer-events-auto opacity-100",
        )}>
          {actions}
        </div>
      )}
      {below}
      {description && <span id={id} hidden>{description}</span>}
    </div>
  );
}

export function NodeLines({ lead, status, title, progress, children }: { lead: ReactNode; status?: ReactNode; title: string; progress: string; children?: ReactNode }) {
  if (useMapDetail() === "simple") {
    return (
      <span data-node-simple className="flex h-full min-w-0 items-center gap-2">
        <span dir="auto" title={title} className="line-clamp-2 min-w-0 flex-1 text-[22px] font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{title}</span>
        {status && <span className="flex shrink-0">{status}</span>}
      </span>
    );
  }
  return (
    <span className="flex h-full min-w-0 flex-col pt-2">
      <span className="flex h-5 min-w-0 shrink-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary">{lead}{status && <span className="ms-auto flex shrink-0">{status}</span>}</span>
      <span dir="auto" title={title} className="mt-[3px] block h-[18px] shrink-0 truncate text-[13px] font-medium leading-[18px] text-ink">{title}</span>
      <span className="block h-4 shrink-0 truncate text-[12px] leading-4 tabular-nums text-ink-secondary">{progress}</span>
      {children}
    </span>
  );
}
