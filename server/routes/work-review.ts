import type { WorkReviewRequest } from "../../shared/office-work.ts";
import type { Viewer, VisibleSet } from "../bot-visibility.ts";
import { cleanChecks, type QaVerdict, type WorkReviews } from "../office-work/reviews.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { Assignment } from "../runtime/types.ts";
import { PASS, type RouteHandler } from "./table.ts";

const ACTIONS: ReadonlySet<string> = new Set<WorkReviewRequest["action"]>(["approve", "undo", "send-back"]);
const BODY_MAX = 16_384;

export interface WorkReviewRouteDeps {
  reviews: Pick<WorkReviews, "approve" | "undo" | "sendBack">;
  row(id: string): Assignment | undefined;
  viewerFor(auth: RequestAuth): Viewer;
  visibleTo(viewer: Viewer): VisibleSet;
  /** Why this reader may not act on the work asked for in that conversation, or null. */
  refusal?(auth: RequestAuth, threadId: string): string | null;
  /** The signed-in person acting, named on work they send back, which may not be the work they asked for. */
  personOf?(auth: RequestAuth): { name: string } | undefined;
}

function request(body: unknown): WorkReviewRequest | string {
  if (!body || typeof body !== "object") return "Send { rowId, action }.";
  const { rowId, action, reason } = body as Record<string, unknown>;
  if (typeof rowId !== "string" || !rowId) return "rowId is required.";
  if (typeof action !== "string" || !ACTIONS.has(action)) return "action must be approve, undo or send-back.";
  if (reason !== undefined && typeof reason !== "string") return "reason must be text.";
  return { rowId, action: action as WorkReviewRequest["action"], ...(reason !== undefined ? { reason } : {}) };
}

/** The person approving done work, taking that back, or sending it back for a fix. Security invariant: only someone who
 * can open both the work's conversation and the one it was asked for in, and who may stop that request, acts on it. */
export function createWorkReviewRoutes(deps: WorkReviewRouteDeps): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== "/api/work/review") return PASS;
    if (method !== "POST") return json(res, 405, { error: "POST only" });
    const asked = request(await readBody(req, BODY_MAX).catch(() => undefined));
    if (typeof asked === "string") return json(res, 400, { error: asked });
    const row = deps.row(asked.rowId), root = row ? deps.row(row.rootId) : undefined;
    const visible = deps.visibleTo(deps.viewerFor(auth));
    const askedIn = root?.assignee.destination.threadId;
    if (!row || !askedIn || !visible.thread(row.assignee.destination.threadId) || !visible.thread(askedIn)) return json(res, 404, { error: "No such work." });
    const notYours = deps.refusal?.(auth, askedIn);
    if (notYours) return json(res, 403, { error: notYours, code: "review_not_yours" });
    const outcome = asked.action === "approve" ? deps.reviews.approve(row.id)
      : asked.action === "undo" ? deps.reviews.undo(row.id)
      : deps.reviews.sendBack(row.id, asked.reason ?? "", deps.personOf?.(auth));
    if (!outcome.ok) return json(res, outcome.status, { error: outcome.error });
    return json(res, 200, { ok: true, ...(outcome.review ? { review: outcome.review } : {}) });
  };
}

export interface QaReviewToolDeps {
  reviews: Pick<WorkReviews, "verdict" | "checkedBy">;
  requireActive(): void;
  readBody(): Promise<unknown>;
  botId(): string;
  /** The running row this turn works on: its hand-off, else the request it answers. */
  handedRow(): string | undefined;
}

function verdictOf(body: unknown): { rowId?: string; verdict: QaVerdict } | string {
  if (!body || typeof body !== "object") return "qa_review takes verdict (approved or sent-back), and reason when sending work back.";
  const { row_id: rowId, verdict, reason, checks } = body as Record<string, unknown>;
  if (verdict !== "approved" && verdict !== "sent-back") return "verdict must be approved or sent-back.";
  if (rowId !== undefined && typeof rowId !== "string") return "row_id must be the work's id from your brief.";
  if (reason !== undefined && typeof reason !== "string") return "reason must be text.";
  const kept = cleanChecks(checks);
  return { ...(rowId ? { rowId } : {}), verdict: { verdict, ...(typeof reason === "string" ? { reason } : {}), ...(kept ? { checks: kept } : {}) } };
}

/** The QA bot's qa_review. Security invariant: a verdict counts only from the turn that was handed the work to check. */
export function createQaReviewToolRoutes(deps: QaReviewToolDeps): RouteHandler {
  return async ({ res, path, method, json }) => {
    if (path !== "/api/internal/qa-review") return PASS;
    if (method !== "POST") return json(res, 405, { error: "method not allowed" });
    deps.requireActive();
    const asked = verdictOf(await deps.readBody());
    if (typeof asked === "string") return json(res, 400, { error: asked });
    const qaRowId = deps.handedRow();
    if (!qaRowId) return json(res, 403, { error: "qa_review records a verdict only while you check work you were handed; this turn was not handed any." });
    const checked = deps.reviews.checkedBy(qaRowId);
    if (asked.rowId && checked && asked.rowId !== checked) return json(res, 403, { error: `This turn checks ${checked}, not ${asked.rowId}.` });
    const outcome = deps.reviews.verdict(qaRowId, deps.botId(), asked.verdict);
    if (!outcome.ok) return json(res, outcome.status, { error: outcome.error });
    return json(res, 200, { text: asked.verdict.verdict === "approved" ? "Approved: the work is done." : "Sent back: the work is reopened with the bot that did it, in the same conversation." });
  };
}
