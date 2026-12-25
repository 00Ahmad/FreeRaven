import type { OfficePlan, OfficeRange } from "../../shared/office-work.ts";
import type { JobInput } from "../job-view.ts";
import type { Assignment } from "../runtime/types.ts";
import type { Message } from "../store.ts";

/** The newest plan written in the conversation between `from` and `until` (still open when absent); by `botId` alone when
 * given, since a room's bots write in one conversation. */
export type PlanReader = (threadId: string, from: number, until?: number, botId?: string) => OfficePlan | undefined;

export interface OfficeWorkInput extends Pick<JobInput, "activityOf" | "nameOf" | "titleOf"> {
  now: number;
  range?: OfficeRange;
  /** What the coordinator's `office` read gives for `now` less the range's window. */
  rows: readonly Assignment[];
  /** Security invariant: a goal whose lead conversation fails this is left out, and a row that fails it is only counted. */
  visible(threadId: string): boolean;
  planOf: PlanReader;
  departmentOf?(botId: string): string | undefined;
  /** The conversation's shown branch, oldest first; asked only for a visible row that waits on the person. */
  pathOf?(threadId: string): readonly Message[];
  /** Whether this reader may settle the card; one who may not is sent to the conversation. */
  mayAnswer?(threadId: string, requestId: string): boolean;
}
