import { Hourglass } from "lucide-react";

import { cn } from "@/lib/cn";
import { countOf } from "../office-words";

export function HoldingLine({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <p data-holding={count} className={cn("flex items-center gap-1.5 text-[12px] leading-4 text-warning", className)}>
      <Hourglass size={14} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{countOf("holding", count)}</span>
    </p>
  );
}
