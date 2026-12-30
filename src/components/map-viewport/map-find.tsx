import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

import type { Box } from "@/lib/map-viewport";
import { matchAt } from "@/lib/office/office-find";
import { reportFound, useOfficeFind } from "@/lib/office/office-find-store";
import type { MinimapContent } from "./Minimap";

export interface FindMarks {
  /** Cards that do not match, or null while nothing is being looked for. */
  dim: ReadonlySet<string> | null;
  /** The match stepped to with Enter. */
  current?: string;
}

const NO_MARKS: FindMarks = { dim: null };
const Marks = createContext<FindMarks>(NO_MARKS);

export function MapFindMarks({ marks, children }: { marks: FindMarks; children: ReactNode }) {
  return <Marks value={marks}>{children}</Marks>;
}

export type FindMark = "dim" | "current" | undefined;

export const markOf = ({ dim, current }: FindMarks, id: string): FindMark => current === id ? "current" : dim?.has(id) ? "dim" : undefined;

export const useFindMark = (id: string): FindMark => markOf(useContext(Marks), id);

export const FIND_MARK_CLASS: Record<Exclude<FindMark, undefined>, string> = {
  dim: "opacity-35 transition-opacity duration-150 motion-reduce:transition-none",
  current: "rounded-xl outline-2 outline-offset-4 outline-accent",
};

/** Dims the cards not `kept`, steps through `steps` in order, and brings the one stepped to into view. */
export function useMapFind({ all, kept, steps = kept, filtering }: { all: readonly string[]; kept: readonly string[]; steps?: readonly string[]; filtering: boolean }, reveal: (id: string) => void): FindMarks {
  const { query, cursor } = useOfficeFind();
  const searching = query.trim() !== "";
  const current = searching ? matchAt(steps, cursor) : undefined;
  const show = useRef(reveal);
  show.current = reveal;

  useEffect(() => { reportFound(searching ? steps.length : null); }, [searching, steps.length]);
  useEffect(() => () => reportFound(null), []);
  useEffect(() => {
    if (current !== undefined) show.current(current);
  }, [current, cursor]);

  const dim = useMemo(() => {
    if (!filtering) return null;
    const shown = new Set(kept);
    return new Set(all.filter((id) => !shown.has(id)));
  }, [all, kept, filtering]);
  return useMemo(() => ({ dim, current }), [dim, current]);
}

/** What the minimap draws: the frames, and every card with its find mark. */
export function useMinimap(frames: readonly Box[], boxes: ReadonlyMap<string, Box>, marks: FindMarks): MinimapContent {
  return useMemo(() => ({
    frames,
    items: [...boxes].map(([id, { x, y, width, height }]) => ({ id, x, y, width, height, mark: markOf(marks, id) })),
  }), [frames, boxes, marks]);
}
