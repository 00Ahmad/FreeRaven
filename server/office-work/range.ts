import { OFFICE_RANGES, type OfficeRange } from "../../shared/office-work.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface OfficeReach {
  windowMs: number;
  goals: number;
  singles: number;
}

export const OFFICE_REACH: Record<OfficeRange, OfficeReach> = {
  today: { windowMs: DAY_MS, goals: 20, singles: 20 },
  week: { windowMs: 7 * DAY_MS, goals: 60, singles: 60 },
  all: { windowMs: 30 * DAY_MS, goals: 150, singles: 100 },
};

/** Today when the request names none; undefined for one there is not. */
export function officeRange(asked: string | null): OfficeRange | undefined {
  return asked === null ? "today" : OFFICE_RANGES.find((range) => range === asked);
}
