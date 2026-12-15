import type { OfficeRowState } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { STATE_DOT, stateLabel } from "./work-words";

export function StatePill({ state, count }: { state: OfficeRowState; count?: number }) {
  return (
    <span data-work-state={state} className={cn("ui-chip shrink-0 bg-ink/[0.05] text-ink-secondary", state === "failed" && "text-danger")}>
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", STATE_DOT[state], state === "working" && "animate-pulse motion-reduce:animate-none")} />
      <span className="truncate">{stateLabel(state)}</span>
      {count !== undefined && <span className="tabular-nums">{count}</span>}
    </span>
  );
}
