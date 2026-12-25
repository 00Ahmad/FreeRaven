import type { OfficeWorkRow } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { quietMs, rowStatus } from "@/lib/office/status";
import { statusDot, statusLabel } from "./office-words";

/** A row's status as a dot and words, the same on every office screen. */
export function StatusMark({ row, now, className }: { row: Pick<OfficeWorkRow, "state" | "lastActivityAt">; now: number; className?: string }) {
  const status = rowStatus(row, now);
  return (
    <span data-row-status={status} className={cn("inline-flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary", className)}>
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", statusDot(status), status === "working" && "animate-pulse motion-reduce:animate-none")} />
      <span className="truncate">{statusLabel(status, quietMs(row, now))}</span>
    </span>
  );
}
