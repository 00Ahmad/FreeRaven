import { memo, useId } from "react";

import { t } from "@/lib/i18n";
import { SINGLES_LABEL, type MapFrame as Frame } from "@/lib/office/project-map-layout";
import { countOf } from "../office/office-words";
import { MapNodeCard } from "./MapNodeCard";

/** `drawn` lists the cards near the screen on a big map; null draws them all. */
export const MapFrame = memo(function MapFrame({ frame, now, pickedId, drawn = null }: { frame: Frame; now: number; pickedId?: string; drawn?: ReadonlySet<string> | null }) {
  const id = useId();
  const goals = frame.goals.filter((goal) => !goal.label).length;
  return (
    <section data-map-frame={frame.key} aria-labelledby={id}>
      <div className="absolute rounded-2xl border border-hairline/50 bg-panel" style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}>
        <h2 id={id} className="flex h-11 min-w-0 items-center gap-1.5 px-4 text-[13px] leading-[18px]">
          <span dir="auto" title={frame.name} className="truncate font-semibold text-ink">{frame.name}</span>
          {goals > 0 && <span className="shrink-0 text-[12px] font-normal leading-4 text-ink-secondary">{countOf("goals", goals)}</span>}
        </h2>
      </div>
      {frame.goals.map((goal) => (
        <div key={goal.id} role="group" aria-label={goal.label ? t("office.singles") : goal.title} {...(goal.label ? { "data-map-singles": frame.key } : { "data-map-goal": goal.id })}>
          {goal.label && (
            <h3 aria-hidden="true" className="absolute flex items-center text-[12px] font-medium leading-4 text-ink-secondary" style={{ left: goal.label.x, top: goal.label.y, height: SINGLES_LABEL - 8 }}>
              {t("office.singles")}
            </h3>
          )}
          {goal.nodes.map((node) => (drawn === null || drawn.has(node.id)) && <MapNodeCard key={node.id} node={node} now={now} picked={node.id === pickedId} />)}
        </div>
      ))}
    </section>
  );
});
