import { chooseOffice } from "./view-choice";

const PREFIX = "freeraven://office/project-map";

/** A link to the project map of one department (or every one, `null`), optionally on one goal. */
export interface OfficeLink {
  department: string | null;
  goalId: string | null;
}

export function officeLinkUrl({ department, goalId }: OfficeLink): string {
  const params = new URLSearchParams();
  if (department !== null) params.set("department", department);
  if (goalId !== null) params.set("goal", goalId);
  const query = params.toString();
  return query ? `${PREFIX}?${query}` : PREFIX;
}

export function parseOfficeLinkUrl(value: string): OfficeLink | null {
  const link = value.trim();
  if (link.slice(0, PREFIX.length).toLowerCase() !== PREFIX) return null;
  const rest = link.slice(PREFIX.length);
  if (rest && !rest.startsWith("?")) return null;
  const params = new URLSearchParams(rest);
  return { department: params.get("department"), goalId: params.get("goal") || null };
}

export function openOfficeLink(link: OfficeLink, show: () => void): void {
  chooseOffice({ department: link.department, goalId: link.goalId, taskId: null });
  show();
}
