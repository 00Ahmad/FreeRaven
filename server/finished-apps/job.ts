import { isTerminal } from "../runtime/tree.ts";
import type { Assignment } from "../runtime/types.ts";

export interface Lead { botId: string; threadId: string }

/** What a person asked for in one conversation, once nothing of it is still open. */
export interface FinishedJob {
  /** The conversation the person asked in. */
  askedIn: Lead;
  startedAt: number;
  rootIds: string[];
  /** The department Leads that did their part, each with the conversation it worked in. */
  leads: Lead[];
}

const placeOf = ({ assignee }: Assignment): Lead => ({ botId: assignee.botId, threadId: assignee.destination.threadId });
const inRoom = ({ assignee }: Assignment) => assignee.destination.groupId !== undefined;
const done = (row: Assignment) => row.status === "completed" && row.mode === "work" && !inRoom(row);

/** `rows` is every request of one conversation with all that was handed out under it. */
export function finishedJob(rows: readonly Assignment[], isLead: (botId: string) => boolean): FinishedJob | null {
  if (!rows.every(isTerminal)) return null;
  const roots = rows.filter((row) => !row.parentId && row.origin.kind === "person" && done(row));
  const [first] = roots;
  if (!first) return null;
  const rootIds = roots.map((root) => root.id);
  const leads = new Map(rows.filter((row) => rootIds.includes(row.rootId) && done(row) && isLead(row.assignee.botId))
    .map((row) => [row.assignee.destination.threadId, placeOf(row)]));
  return leads.size ? { askedIn: placeOf(first), startedAt: Math.min(...roots.map((root) => root.createdAt)), rootIds, leads: [...leads.values()] } : null;
}
