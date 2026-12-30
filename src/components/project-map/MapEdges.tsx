import { memo, useId } from "react";

import type { ProjectMapLayout } from "@/lib/office/project-map-layout";
import { edgePath } from "@/lib/office/project-map-path";
import { EDGE_KINDS, EDGE_LOOK } from "./edge-look";

export const MapEdges = memo(function MapEdges({ map }: { map: ProjectMapLayout }) {
  const id = useId().replace(/\W/g, "");
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[1] overflow-visible" width={map.width} height={map.height}>
      <defs>
        {EDGE_KINDS.map((kind) => (
          <marker key={kind} id={`${id}-${kind}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0 0L8 4L0 8z" className={EDGE_LOOK[kind].arrow} />
          </marker>
        ))}
      </defs>
      {map.edges.map((edge) => (
        <path key={edge.id} data-edge={edge.kind} data-from={edge.from} data-to={edge.to} d={edgePath(edge.points)} fill="none" strokeWidth={EDGE_LOOK[edge.kind].width}
          strokeDasharray={EDGE_LOOK[edge.kind].dash} markerEnd={`url(#${id}-${edge.kind})`} className={EDGE_LOOK[edge.kind].line} />
      ))}
    </svg>
  );
});
