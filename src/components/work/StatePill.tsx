import { cn } from "@/lib/cn";
import type { RowStatus } from "@/lib/office/status";
import { statusDot, statusLabel } from "../office/office-words";

export function StatePill({ status, count }: { status: RowStatus; count: number }) {
  return (
    <span data-work-state={status} className="ui-chip shrink-0 gap-1.5 bg-ink/[0.05] text-ink-secondary">
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", statusDot(status), status === "working" && "animate-pulse motion-reduce:animate-none")} />
      <span className="truncate">{statusLabel(status)}</span>
      <span className="tabular-nums">{count}</span>
    </span>
  );
}
