import { memo, useId } from "react";

import type { MapFrame as Frame } from "@/lib/office/project-map-layout";
import { countOf } from "../office/office-words";
import { MapNodeCard } from "./MapNodeCard";

export const MapFrame = memo(function MapFrame({ frame, now, pickedId }: { frame: Frame; now: number; pickedId?: string }) {
  const id = useId();
  return (
    <section data-map-frame={frame.key} aria-labelledby={id}>
      <div className="absolute rounded-2xl border border-hairline/50 bg-panel" style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}>
        <h2 id={id} className="flex h-11 min-w-0 items-center gap-1.5 px-4 text-[13px] leading-[18px]">
          <span dir="auto" title={frame.name} className="truncate font-semibold text-ink">{frame.name}</span>
          <span className="shrink-0 text-[12px] font-normal leading-4 text-ink-secondary">{countOf("goals", frame.goals.length)}</span>
        </h2>
      </div>
      {frame.goals.map((goal) => (
        <div key={goal.id} role="group" aria-label={goal.title} data-map-goal={goal.id}>
          {goal.nodes.map((node) => <MapNodeCard key={node.id} node={node} now={now} picked={node.id === pickedId} />)}
        </div>
      ))}
    </section>
  );
});
