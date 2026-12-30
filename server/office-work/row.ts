import type { OfficePlan, OfficeWorkRow } from "../../shared/office-work.ts";
import { clippedResult } from "../job-view.ts";
import { withoutDeliveredNote } from "../peer-provenance.ts";
import { isTerminal } from "../runtime/tree.ts";
import type { Assignment } from "../runtime/types.ts";
import { officeAsk } from "./ask.ts";
import type { OfficeWorkInput } from "./input.ts";
import { rowReferences } from "./references.ts";
import { treeRevisions } from "./revisions.ts";
import { officeRowState } from "./row-state.ts";
import type { OfficeTree } from "./trees.ts";

const TASK_CLIP = 120;
export const SCOPE_CLIP = 4_000;
export const DONE_WHEN_CLIP = 1_000;
export const FILES_SHOWN = 50;

const clipped = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
export const firstLine = (text: string) => clipped(text.trim().split(/\r?\n/, 1)[0]?.trim() ?? "", TASK_CLIP);
export const requestLine = (brief: string) => firstLine(withoutDeliveredNote(brief.trim()));

export const nameIn = (input: Pick<OfficeWorkInput, "nameOf">) => (botId: string) => input.nameOf(botId) ?? botId;
/** The bot whose words count in the row's conversation: in a room, only its own. */
export const writerIn = ({ assignee }: Pick<Assignment, "assignee">) => assignee.destination.groupId ? assignee.botId : undefined;

function rowPlan(row: Assignment, planOf: OfficeWorkInput["planOf"]): OfficePlan | undefined {
  if (row.status === "queued" || row.executions === 0) return undefined;
  // Every turn of a row restarts `startedAt`, and a plan from an earlier turn is still its plan.
  const from = row.executions > 1 ? row.createdAt : row.startedAt ?? row.createdAt;
  return planOf(row.assignee.destination.threadId, from, isTerminal(row) ? row.finishedAt ?? row.lastActivityAt : undefined, writerIn(row));
}

/** How the rows of one tree read to the person. Security invariant: called only with rows of `tree.listed`. */
export function rowsOf(tree: OfficeTree, input: OfficeWorkInput): OfficeWorkRow[] {
  const nameOf = nameIn(input);
  const listed = [...tree.listed.values()];
  const revisions = treeRevisions(listed);
  const replaces = new Map([...revisions].flatMap(([id, { replacedBy }]) => replacedBy ? [[replacedBy, id] as const] : []));
  const asked = (row: Assignment): string => requestLine(row.brief) || askedBefore(row.id);
  const askedBefore = (id: string): string => {
    const earlier = tree.listed.get(replaces.get(id) ?? "");
    return earlier ? asked(earlier) : "";
  };
  return listed.map((row): OfficeWorkRow => {
    const { botId, destination: { threadId, groupId } } = row.assignee;
    const state = officeRowState(row, isTerminal(row) ? undefined : input.activityOf(row));
    const title = input.titleOf(row)?.trim();
    const brief = row.brief.trim();
    const ended = isTerminal(row) || row.status === "waiting" || row.status === "needs_input";
    const result = ended ? row.result.trim() : "";
    const plan = rowPlan(row, input.planOf);
    const files = row.evidence?.filesChanged;
    const review = row.status === "cancelled" ? undefined : input.reviewOf?.(row.id);
    const fix = review?.state === "sent-back" ? input.fixOf?.(row.id) : undefined;
    const ask = state === "needs-you" ? officeAsk(row, input.pathOf?.(threadId) ?? [], (requestId) => input.mayAnswer?.(threadId, requestId) ?? true) : undefined;
    return {
      id: row.id, botId, botName: nameOf(botId), threadId, ...(groupId ? { groupId } : {}),
      task: (row.parentId ? asked(row) || title : title || asked(row)) ?? "", state,
      ...(state === "needs-you" && row.question ? { question: row.question } : {}),
      ...(result ? { result: clippedResult(result) } : {}),
      ...(row.startedAt !== undefined ? { startedAt: row.startedAt } : {}),
      ...(row.finishedAt !== undefined ? { finishedAt: row.finishedAt } : {}),
      department: input.departmentOf?.(botId)?.trim() ?? "",
      ...rowReferences(row, tree, nameOf),
      ...(brief ? { scope: clipped(brief, SCOPE_CLIP) } : {}),
      ...(row.doneWhen?.trim() ? { doneWhen: clipped(row.doneWhen.trim(), DONE_WHEN_CLIP) } : {}),
      ...(plan ? { plan } : {}),
      ...revisions.get(row.id),
      ...(fix && tree.listed.has(fix) ? { replacedBy: fix } : {}),
      ...(review ? { review } : {}),
      lastActivityAt: row.lastActivityAt,
      stateSince: isTerminal(row) ? row.finishedAt ?? row.lastActivityAt : row.lastActivityAt,
      ...(files?.length ? { files: files.slice(0, FILES_SHOWN) } : {}),
      ...(ask ? { ask } : {}),
    };
  });
}
