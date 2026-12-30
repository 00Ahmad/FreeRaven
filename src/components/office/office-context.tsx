import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { OfficeRange, OfficeWorkView } from "../../../shared/office-work";
import { departmentSummaries, shownDepartment, type DepartmentSummary } from "@/lib/office/departments";
import { useOfficeChoice } from "@/lib/office/view-choice";
import type { TeamMapSection } from "@/lib/team-map";
import type { Bot } from "@/state/store";
import { useLiveRead, type LiveRead } from "./use-live-read";
import { useOfficeSections } from "./use-office-sections";

/** How often time labels ("Quiet 12 min", "Started 1 hour ago") move on while nothing else changes. */
export const OFFICE_CLOCK_MS = 30_000;

export const workPath = (range: OfficeRange): string => range === "today" ? "/api/work" : `/api/work?range=${range}`;
const sameWork = (held: OfficeWorkView, next: OfficeWorkView) => JSON.stringify({ ...held, now: 0 }) === JSON.stringify({ ...next, now: 0 });

export interface Office {
  /** Null until the first read answers. Its goals stay the same objects until the work changes; its `now` is `now`. */
  view: OfficeWorkView | null;
  /** The server's time now, moved on every OFFICE_CLOCK_MS: what time labels and "quiet" go by. */
  now: number;
  /** The work read: whether it is failing, and Try again. */
  live: LiveRead<OfficeWorkView>;
  refresh: () => void;
  bots: Bot[];
  sections: TeamMapSection<Bot>[];
  summaries: DepartmentSummary[];
  /** The department on screen, or null for all of them. */
  department: string | null;
}

const OfficeContext = createContext<Office | null>(null);
const ToolsSlot = createContext<HTMLElement | null>(null);

/** One read of the office's work for every screen that shows it. */
export function OfficeProvider({ children }: { children: ReactNode }) {
  const choice = useOfficeChoice();
  const live = useLiveRead(workPath(choice.range), sameWork);
  const read = live.data;
  const now = useServerClock(read ? read.now - live.readAt : 0);
  const view = useMemo(() => read && { ...read, now }, [read, now]);
  const refresh = live.refresh;
  const { bots, sections } = useOfficeSections();
  const summaries = useMemo(
    () => departmentSummaries(sections.map(({ key, name, chiefs, members }) => ({ key, name, bots: chiefs.length + members.length })), view),
    [sections, view],
  );
  const department = shownDepartment(choice.department, summaries);
  const office = useMemo(() => ({ view, now, live, refresh, bots, sections, summaries, department }), [view, now, live, refresh, bots, sections, summaries, department]);
  return <OfficeContext.Provider value={office}>{children}</OfficeContext.Provider>;
}

function useServerClock(skew: number): number {
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => {
    setAt(Date.now());
    const timer = window.setInterval(() => setAt(Date.now()), OFFICE_CLOCK_MS);
    return () => window.clearInterval(timer);
  }, [skew]);
  return at + skew;
}

export function useOffice(): Office {
  const office = useContext(OfficeContext);
  if (!office) throw new Error("useOffice needs an OfficeProvider above it");
  return office;
}

export function OfficeToolsHost({ children }: { children: (slot: ReactNode) => ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return <ToolsSlot.Provider value={slot}>{children(<div ref={setSlot} data-office-tools className="flex min-w-0 flex-wrap items-center gap-2" />)}</ToolsSlot.Provider>;
}

/** A page's own controls, drawn at the end of the shared header, or in place when the page stands alone. */
export function OfficeTools({ children }: { children: ReactNode }) {
  const slot = useContext(ToolsSlot);
  return slot ? createPortal(children, slot) : <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
