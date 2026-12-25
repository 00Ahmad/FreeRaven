import type { OfficeWorkRow } from "../../shared/office-work.ts";

/** The lead's department first, then the others in the order their work was handed out. */
export const goalDepartments = (lead: OfficeWorkRow, rows: readonly OfficeWorkRow[]): string[] =>
  [...new Set([lead, ...rows].map((row) => row.department ?? ""))];
