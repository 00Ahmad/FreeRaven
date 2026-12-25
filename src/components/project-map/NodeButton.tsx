import { useId, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { MapNode } from "@/lib/office/project-map-layout";

export function NodeButton({ node, picked = false, description, onClick, className, below, children }: {
  node: MapNode;
  picked?: boolean;
  description?: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  below?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="absolute z-[2]" style={{ left: node.x, top: node.y, width: node.width }}>
      <button type="button" data-map-node={node.id} data-node-kind={node.kind} aria-current={picked || undefined} aria-describedby={description ? id : undefined} onClick={onClick} style={{ height: node.height }}
        className={cn("block w-full rounded-xl border border-hairline/60 bg-card px-3 text-start transition-colors duration-[120ms] hover:border-ink-tertiary motion-reduce:transition-none", className, picked && "border-accent ring-1 ring-accent hover:border-accent")}>
        {children}
      </button>
      {below}
      {description && <span id={id} hidden>{description}</span>}
    </div>
  );
}

export function NodeLines({ lead, status, title, progress, children }: { lead: ReactNode; status?: ReactNode; title: string; progress: string; children?: ReactNode }) {
  return (
    <span className="flex h-full min-w-0 flex-col pt-2">
      <span className="flex h-5 min-w-0 shrink-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary">{lead}{status && <span className="ms-auto flex shrink-0">{status}</span>}</span>
      <span dir="auto" title={title} className="mt-[3px] block h-[18px] shrink-0 truncate text-[13px] font-medium leading-[18px] text-ink">{title}</span>
      <span className="block h-4 shrink-0 truncate text-[12px] leading-4 tabular-nums text-ink-secondary">{progress}</span>
      {children}
    </span>
  );
}
