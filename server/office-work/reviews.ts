import { existsSync, readFileSync } from "node:fs";

import type { WorkReview, WorkReviewCheck } from "../../shared/office-work.ts";
import { qaBotFor, type QaCandidate } from "../../shared/qa-bot.ts";
import { writeFileAtomic } from "../atomic.ts";
import { isTerminal } from "../runtime/tree.ts";
import type { Assignment, Requester } from "../runtime/types.ts";

export const REVIEWS_FILE = "work-reviews.json";
/** Finished work is kept for 30 days; so are its reviews. */
export const REVIEW_KEPT_MS = 30 * 24 * 60 * 60 * 1000;
export const REASON_MAX = 2_000;
export const CHECKS_MAX = 30;
export const CHECK_TEXT_MAX = 300;
const RESULT_SHOWN = 6_000;

/** One row's review as stored: what the board shows, and the rows it links. */
export interface StoredReview extends WorkReview {
  /** The QA bot's row checking this one. */
  qaRowId?: string;
  /** The QA bot's conversation this work's checks run in, its fixes' checks included. */
  qaThreadId?: string;
  /** The row doing the fix this one was sent back for. */
  fixRowId?: string;
  /** Set on a fix's row while it is unfinished: the row it fixes, whose sent-back review it shows. */
  fixOf?: string;
  /** What an approval replaced, for its Undo; null when the row had no review. */
  before?: StoredReview | null;
}

interface ReviewsFile {
  version: 1;
  reviews: Record<string, StoredReview>;
}

export type Reviewer = { botId: string; name: string } | { person: true; name?: string };

export interface WorkReviewsDeps {
  /** null keeps reviews in memory only. */
  file: string | null;
  now(): number;
  /** Rows that finish before this time never enter review: only work done while this server runs is handed to QA. */
  since: number;
  bots(): readonly QaCandidate[];
  row(id: string): Assignment | undefined;
  /** The conversation a QA bot checks one row's work in, opened for it. */
  openQaThread(qa: QaCandidate, row: Assignment): string;
  followUp(rowId: string, target: { botId: string; threadId: string }, text: string, options: { requester: Requester; rework?: boolean }): { id: string; status: string };
  /** After every change a reader of the board would see. */
  changed(): void;
  /** Runs `work` after the runtime write that called `seen` has returned. */
  later(work: () => void): void;
  log(line: string): void;
}

export interface QaVerdict {
  verdict: "approved" | "sent-back";
  reason?: string;
  checks?: WorkReviewCheck[];
}

export type ReviewOutcome = { ok: true; review: WorkReview | undefined } | { ok: false; status: number; error: string };

const refused = (status: number, error: string): ReviewOutcome => ({ ok: false, status, error });

function readReviews(file: string | null, keptAfter: number): Map<string, StoredReview> {
  if (!file || !existsSync(file)) return new Map();
  let parsed: unknown;
  try { parsed = JSON.parse(readFileSync(file, "utf8")); } catch { return new Map(); }
  const reviews = parsed && typeof parsed === "object" ? (parsed as Partial<ReviewsFile>).reviews : undefined;
  if (!reviews || typeof reviews !== "object") return new Map();
  return new Map(Object.entries(reviews).filter((entry): entry is [string, StoredReview] => {
    const review = entry[1] as Partial<StoredReview> | null;
    return Boolean(review) && typeof review!.state === "string" && ["waiting", "checking", "approved", "sent-back"].includes(review!.state)
      && (review!.at ?? 0) >= keptAfter;
  }));
}

/** The review as the board reads it: the stored links stay on the server. */
export function shownReview(review: StoredReview): WorkReview {
  return {
    state: review.state, ...(review.by ? { by: review.by } : {}), ...(review.at !== undefined ? { at: review.at } : {}),
    ...(review.reason ? { reason: review.reason } : {}), ...(review.checks?.length ? { checks: review.checks } : {}),
  };
}

/** Checks a reviewer wrote, kept to what the board can show; anything that is not one is dropped. */
export function cleanChecks(raw: unknown): WorkReviewCheck[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const checks = raw.flatMap((check): WorkReviewCheck[] => {
    if (!check || typeof check !== "object") return [];
    const { text, state } = check as { text?: unknown; state?: unknown };
    if (typeof text !== "string" || !text.trim() || (state !== "pass" && state !== "fail" && state !== "todo")) return [];
    return [{ text: text.trim().slice(0, CHECK_TEXT_MAX), state }];
  }).slice(0, CHECKS_MAX);
  return checks.length ? checks : undefined;
}

const whoName = (by: Reviewer | undefined) => !by ? "Someone" : "person" in by ? by.name ?? "The person" : `@${by.name}`;

function qaBrief(row: Assignment, builder: string, sentBack: number): string {
  const result = row.result.trim();
  return [
    `@${builder} finished this work${sentBack ? " after a fix" : ""}. Check it as the department's QA.`,
    `The work they were given:\n${row.brief.trim()}`,
    ...(row.doneWhen?.trim() ? [`Done when: ${row.doneWhen.trim()}`] : []),
    `What @${builder} said when they finished:\n${result ? result.slice(0, RESULT_SHOWN) : "(nothing)"}`,
    `When you have checked it, call qa_review with row_id "${row.id}" and verdict "approved", or "sent-back" with a reason saying what to fix; add the checks you ran. Sending it back reopens the work with @${builder} in the same conversation.`,
  ].join("\n\n");
}

function fixBrief(row: Assignment, by: Reviewer, reason: string, checks: readonly WorkReviewCheck[] | undefined): string {
  const failed = (checks ?? []).filter((check) => check.state !== "pass");
  return [
    `${whoName(by)} sent your finished work back for a fix:\n${reason}`,
    ...(failed.length ? [`Checks still open:\n${failed.map((check) => `- [${check.state}] ${check.text}`).join("\n")}`] : []),
    `The work you were given:\n${row.brief.trim()}`,
    "Fix it here, in this conversation, and finish as before.",
  ].join("\n\n");
}

/** The QA review of done work: a done row in a department with a QA bot is handed to it, and the QA bot or the person
 * approves it or sends it back to the bot that did it. */
export function createWorkReviews(deps: WorkReviewsDeps) {
  const reviews = readReviews(deps.file, deps.now() - REVIEW_KEPT_MS);
  const byQaRow = new Map<string, string>();
  const byQaThread = new Map<string, Set<string>>();
  const indexThread = (rowId: string, threadId: string | undefined, on: boolean) => {
    if (!threadId) return;
    const rows = byQaThread.get(threadId) ?? new Set<string>();
    if (on) rows.add(rowId); else rows.delete(rowId);
    if (rows.size) byQaThread.set(threadId, rows); else byQaThread.delete(threadId);
  };
  const inQaThread = (threadId: string) => [...(byQaThread.get(threadId) ?? [])].map((rowId) => [rowId, reviews.get(rowId)!] as const);
  for (const [rowId, review] of reviews) {
    if (review.qaRowId) byQaRow.set(review.qaRowId, rowId);
    indexThread(rowId, review.qaThreadId, true);
  }

  function save(): void {
    if (deps.file) writeFileAtomic(deps.file, JSON.stringify({ version: 1, reviews: Object.fromEntries(reviews) } satisfies ReviewsFile));
  }
  function put(rowId: string, review: StoredReview | undefined): void {
    const old = reviews.get(rowId);
    if (old?.qaRowId && old.qaRowId !== review?.qaRowId) byQaRow.delete(old.qaRowId);
    if (old?.qaThreadId !== review?.qaThreadId) indexThread(rowId, old?.qaThreadId, false);
    if (review) reviews.set(rowId, review); else reviews.delete(rowId);
    if (review?.qaRowId) byQaRow.set(review.qaRowId, rowId);
    indexThread(rowId, review?.qaThreadId, true);
    save();
    deps.changed();
  }

  const botOf = (botId: string) => deps.bots().find((bot) => bot.id === botId);
  const qaFor = (row: Assignment) => {
    const builder = botOf(row.assignee.botId);
    return builder ? qaBotFor(deps.bots(), builder.section, builder.id) : undefined;
  };
  const isQaRow = (rowId: string) => byQaRow.has(rowId);

  function hand(rowId: string): void {
    const review = reviews.get(rowId), row = deps.row(rowId);
    if (!review || review.state !== "waiting" || review.qaRowId || !row || row.status !== "completed") return;
    const qa = review.by && "botId" in review.by ? botOf(review.by.botId) : undefined;
    if (!qa) return;
    try {
      const qaThreadId = review.qaThreadId ?? deps.openQaThread(qa, row);
      const sentBack = row.rework ? 1 : 0;
      const handed = deps.followUp(row.id, { botId: qa.id, threadId: qaThreadId }, qaBrief(row, botOf(row.assignee.botId)?.name ?? row.assignee.botId, sentBack), {
        requester: { kind: "bot_turn", botId: row.assignee.botId, threadId: row.assignee.destination.threadId },
      });
      const now = reviews.get(rowId);
      if (!now || now.state !== "waiting") return;
      put(rowId, { ...now, qaRowId: handed.id, qaThreadId, ...(handed.status === "running" ? { state: "checking", at: deps.now() } : {}) });
    } catch (error) {
      deps.log(`work review: ${row.id} was not handed to @${qa.name}: ${error instanceof Error ? error.message : String(error)}`);
      if (reviews.get(rowId)?.state === "waiting") put(rowId, undefined);
    }
  }

  /** The open review whose QA conversation `row` runs in, once that review's own check has ended: a new run there, such
   * as the person asking the QA bot to check again, takes that check's place. */
  function recheckOf(row: Assignment): string | undefined {
    if (isTerminal(row) || row.parentId !== undefined) return undefined;
    const { botId, destination: { threadId } } = row.assignee;
    for (const [rowId, review] of inQaThread(threadId)) {
      if (review.state !== "waiting" && review.state !== "checking") continue;
      if (!review.by || !("botId" in review.by) || review.by.botId !== botId) continue;
      const current = review.qaRowId ? deps.row(review.qaRowId) : undefined;
      if (!current || isTerminal(current)) return rowId;
    }
    return undefined;
  }

  /** Every assignment row as the runtime writes it. Never writes assignments itself: the hand-off runs `later`. */
  function seen(row: Assignment): void {
    const recheck = byQaRow.has(row.id) ? undefined : recheckOf(row);
    if (recheck) {
      const review = reviews.get(recheck)!;
      put(recheck, { ...review, qaRowId: row.id, ...(row.status === "running" ? { state: "checking" } : { state: "waiting" }), at: deps.now() });
      return;
    }
    const checked = byQaRow.get(row.id);
    if (checked) {
      const review = reviews.get(checked);
      if (review?.qaRowId !== row.id) return;
      if (review.state === "waiting" && row.status === "running") put(checked, { ...review, state: "checking", at: deps.now() });
      else if (review.state === "checking" && isTerminal(row)) put(checked, { ...review, state: "waiting", at: deps.now() });
      return;
    }
    const review = reviews.get(row.id);
    if (review?.fixOf && (row.status === "failed" || row.status === "cancelled")) return put(row.id, undefined);
    if (row.status !== "completed" || (review && !review.fixOf) || (row.finishedAt ?? 0) < deps.since) return;
    if (row.parentId === undefined || row.mode !== "work" || isQaRow(row.id)) return;
    const qa = qaFor(row);
    if (!qa) { if (review) put(row.id, undefined); return; }
    put(row.id, { state: "waiting", by: { botId: qa.id, name: qa.name }, at: deps.now(), ...(review?.qaThreadId ? { qaThreadId: review.qaThreadId } : {}) });
    deps.later(() => hand(row.id));
  }

  function sendBack(row: Assignment, by: Reviewer, reasonRaw: string, checks: WorkReviewCheck[] | undefined, current: StoredReview | undefined): ReviewOutcome {
    const reason = reasonRaw.trim().slice(0, REASON_MAX);
    if (!reason) return refused(400, "Say what to fix: a reason is required to send work back.");
    const requester: Requester = "botId" in by
      ? { kind: "bot_turn", botId: by.botId, ...(current?.qaThreadId ? { threadId: current.qaThreadId } : {}) }
      : { kind: "person", threadId: row.assignee.destination.threadId };
    let fix: { id: string };
    try {
      fix = deps.followUp(row.id, { botId: row.assignee.botId, threadId: row.assignee.destination.threadId }, fixBrief(row, by, reason, checks), { requester, rework: true });
    } catch (error) {
      return refused(409, error instanceof Error ? error.message : String(error));
    }
    const at = deps.now();
    const sent: StoredReview = { state: "sent-back", by, at, reason, ...(checks?.length ? { checks } : {}), ...(current?.qaThreadId ? { qaThreadId: current.qaThreadId } : {}) };
    put(row.id, { ...sent, ...(current?.qaRowId ? { qaRowId: current.qaRowId } : {}), fixRowId: fix.id });
    if (!reviews.has(fix.id)) put(fix.id, { ...sent, fixOf: row.id });
    return { ok: true, review: shownReview(sent) };
  }

  function doneRow(rowId: string): Assignment | ReviewOutcome {
    const row = deps.row(rowId);
    if (!row) return refused(404, "No such work.");
    if (row.status !== "completed") return refused(409, row.status === "cancelled" ? "That work was stopped, so it is not reviewed." : "That work is not done yet.");
    if (isQaRow(row.id)) return refused(409, "That row is a QA check, not work to review.");
    return row;
  }

  return {
    seen,

    /** Hands to QA what was waiting for it when the server stopped. */
    resume(): void {
      for (const [rowId, review] of reviews) if (review.state === "waiting" && !review.qaRowId) deps.later(() => hand(rowId));
    },

    reviewOf(rowId: string): WorkReview | undefined {
      const review = reviews.get(rowId);
      return review ? shownReview(review) : undefined;
    },

    /** The row the QA row `qaRowId` checks. */
    checkedBy(qaRowId: string): string | undefined {
      return byQaRow.get(qaRowId);
    },

    /** The work `row` checks: the row it was handed or took the check of, else the work whose QA conversation it runs in. */
    checkOf(row: Pick<Assignment, "id" | "assignee">): string | undefined {
      const checked = byQaRow.get(row.id);
      if (checked) return checked;
      return inQaThread(row.assignee.destination.threadId).find(([, review]) => !review.fixOf)?.[0];
    },

    /** The row doing the fix `rowId` was sent back for. */
    fixOf(rowId: string): string | undefined {
      const review = reviews.get(rowId);
      return review?.state === "sent-back" ? review.fixRowId : undefined;
    },

    /** The QA bot's verdict, from its turn on `qaRowId`. Security: only the QA bot that row was handed to may give it. */
    verdict(qaRowId: string, botId: string, verdict: QaVerdict): ReviewOutcome {
      const rowId = byQaRow.get(qaRowId);
      const review = rowId ? reviews.get(rowId) : undefined;
      if (!rowId || !review || review.qaRowId !== qaRowId) return refused(404, "This conversation is not checking any work: qa_review records the verdict on work you were handed to check.");
      const qa = botOf(botId), handedTo = review.by && "botId" in review.by ? review.by.botId : undefined;
      if (!qa || (handedTo && handedTo !== botId)) return refused(403, "That work was handed to another QA bot.");
      if (review.state === "approved" || review.state === "sent-back") {
        return refused(409, `${whoName(review.by)} already ${review.state === "approved" ? "approved" : "sent back"} this work, so your verdict was not recorded.`);
      }
      const row = deps.row(rowId);
      if (!row || row.status !== "completed") return refused(409, "That work is no longer done.");
      const by = { botId: qa.id, name: qa.name };
      const checks = verdict.checks?.length ? verdict.checks : undefined;
      if (verdict.verdict === "sent-back") return sendBack(row, by, verdict.reason ?? "", checks, review);
      const approved: StoredReview = { ...review, state: "approved", by, at: deps.now(), ...(checks ? { checks } : {}) };
      delete approved.reason;
      put(rowId, approved);
      return { ok: true, review: shownReview(approved) };
    },

    approve(rowId: string): ReviewOutcome {
      const row = doneRow(rowId);
      if ("ok" in row) return row;
      const current = reviews.get(row.id);
      if (current?.state === "approved") return { ok: true, review: shownReview(current) };
      if (current?.state === "sent-back") return refused(409, "That work was sent back for a fix: approve the fix instead.");
      const approved: StoredReview = { state: "approved", by: { person: true }, at: deps.now(), before: current ?? null,
        ...(current?.qaRowId ? { qaRowId: current.qaRowId } : {}), ...(current?.qaThreadId ? { qaThreadId: current.qaThreadId } : {}),
        ...(current?.checks ? { checks: current.checks } : {}) };
      put(row.id, approved);
      return { ok: true, review: shownReview(approved) };
    },

    /** Takes back the person's own approval: the row's review is what it was before. */
    undo(rowId: string): ReviewOutcome {
      const current = reviews.get(rowId);
      if (current?.state !== "approved" || !current.by || !("person" in current.by) || current.before === undefined) {
        return refused(409, "Only the person's own approval can be undone.");
      }
      const before = current.before;
      put(rowId, before ?? undefined);
      return { ok: true, review: before ? shownReview(before) : undefined };
    },

    /** `person` names who sent it back when the reader is a signed-in person, so the fix is not read as the requester's. */
    sendBack(rowId: string, reason: string, person?: { name: string }): ReviewOutcome {
      const row = doneRow(rowId);
      if ("ok" in row) return row;
      const current = reviews.get(row.id);
      if (current?.state === "sent-back") return refused(409, "That work was already sent back for a fix.");
      const name = person?.name.trim();
      return sendBack(row, { person: true, ...(name ? { name } : {}) }, reason, undefined, current);
    },
  };
}

export type WorkReviews = ReturnType<typeof createWorkReviews>;
