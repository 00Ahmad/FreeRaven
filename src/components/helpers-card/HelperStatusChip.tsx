import { cn } from "@/lib/cn";
import type { HelperStatus } from "@/lib/helper-rows";

const TONE: Record<HelperStatus, string> = {
  "needs-you": "bg-warning",
  working: "bg-accent animate-pulse motion-reduce:animate-none",
  waiting: "bg-ink-tertiary",
  done: "bg-success",
  failed: "bg-danger",
  stopped: "bg-ink-tertiary",
  expired: "bg-ink-tertiary",
};

export function HelperStatusChip({ status, children }: { status: HelperStatus; children: string }) {
  return (
    <span data-helper-status={status}
      className={cn("ui-chip shrink-0 gap-1.5 bg-ink/[0.06] tabular-nums",
        status === "needs-you" ? "text-ink" : status === "failed" ? "text-danger" : "text-ink-secondary")}>
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", TONE[status])} />
      {children}
    </span>
  );
}
