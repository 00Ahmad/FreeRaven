import { Hourglass } from "lucide-react";

import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { heldUpBy } from "@/lib/office/dependencies";
import { needsAttention } from "@/lib/office/status";
import { countOf } from "../office/office-words";

export function HoldingUp({ row, goal, now }: { row: OfficeWorkRow; goal: OfficeGoal | undefined; now: number }) {
  const held = goal && needsAttention(row, now) ? heldUpBy(row, goal.rows).length : 0;
  if (!held) return null;
  return (
    <p data-holding-up className="flex items-center gap-1.5 text-[12px] font-medium leading-4 text-warning">
      <Hourglass size={14} aria-hidden="true" className="shrink-0" />
      {countOf("holding", held)}
    </p>
  );
}
