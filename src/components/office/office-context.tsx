import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { OfficeWorkView } from "../../../shared/office-work";
import { departmentSummaries, shownDepartment, type DepartmentSummary } from "@/lib/office/departments";
import { useOfficeChoice } from "@/lib/office/view-choice";
import type { TeamMapSection } from "@/lib/team-map";
import type { Bot } from "@/state/store";
import { useOfficeWork } from "../work/use-office-work";
import { useOfficeSections } from "./use-office-sections";

export interface Office {
  /** Null until the first read answers. */
  view: OfficeWorkView | null;
  error: string | null;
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
  const { view, error, refresh } = useOfficeWork(choice.range);
  const { bots, sections } = useOfficeSections();
  const summaries = useMemo(
    () => departmentSummaries(sections.map(({ key, name, chiefs, members }) => ({ key, name, bots: chiefs.length + members.length })), view),
    [sections, view],
  );
  const department = shownDepartment(choice.department, summaries);
  const office = useMemo(() => ({ view, error, refresh, bots, sections, summaries, department }), [view, error, refresh, bots, sections, summaries, department]);
  return <OfficeContext.Provider value={office}>{children}</OfficeContext.Provider>;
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
