import type { IncomingMessage } from "node:http";
import { describe, expect, it } from "vitest";

import type { VisibleSet } from "../bot-visibility.ts";
import { requiredScope, type RequestAuth } from "../request-auth.ts";
import type { Assignment } from "../runtime/types.ts";
import { recordedResponse } from "../testing/route-response.ts";
import { PASS, type RouteContext } from "./table.ts";
import { createQaReviewToolRoutes, createWorkReviewRoutes, type QaReviewToolDeps, type WorkReviewRouteDeps } from "./work-review.ts";

const row = (id: string, botId: string, patch: Partial<Assignment> = {}) =>
  ({ id, rootId: patch.parentId ? "root" : id, status: "completed", assignee: { botId, destination: { kind: "work_thread", threadId: `t-${botId}` } }, ...patch }) as Assignment;
const ROWS = new Map([row("root", "lead"), row("done", "helper", { parentId: "root" })].map((r) => [r.id, r]));

function serve(patch: { hidden?: string[]; refusal?: WorkReviewRouteDeps["refusal"]; personOf?: WorkReviewRouteDeps["personOf"] } = {}) {
  const calls: unknown[][] = [];
  const outcome = { ok: true as const, review: { state: "approved" as const, by: { person: true as const }, at: 5 } };
  const deps: WorkReviewRouteDeps = {
    reviews: {
      approve: (id) => { calls.push(["approve", id]); return outcome; },
      undo: (id) => { calls.push(["undo", id]); return { ok: true, review: undefined }; },
      sendBack: (id, reason, person) => { calls.push(["send-back", id, reason, ...(person ? [person] : [])]); return reason ? outcome : { ok: false, status: 400, error: "reason" }; },
    },
    row: (id) => ROWS.get(id),
    viewerFor: () => ({ kind: "all" }),
    visibleTo: () => ({ thread: (threadId: string) => !(patch.hidden ?? []).includes(threadId) }) as VisibleSet,
    ...(patch.refusal ? { refusal: patch.refusal } : {}),
    ...(patch.personOf ? { personOf: patch.personOf } : {}),
  };
  const route = createWorkReviewRoutes(deps);
  const post = async (body: unknown, method = "POST") => {
    const sent = recordedResponse();
    const ctx = {
      req: { headers: {} } as IncomingMessage, res: sent.res, url: new URL("http://x/api/work/review"), path: "/api/work/review", method,
      auth: { kind: "loopback", scopes: ["client"] } as unknown as RequestAuth, json: sent.json, readBody: async () => body,
    } as unknown as RouteContext;
    return (await route(ctx)) === PASS ? PASS : { status: sent.status, body: sent.body };
  };
  return { post, calls };
}

describe("POST /api/work/review", () => {
  it("is open to a chat device like stopping work is", () => {
    expect(requiredScope("POST", "/api/work/review")).toBe("client");
  });

  it("approves, takes an approval back and sends work back with a reason", async () => {
    const { post, calls } = serve();
    expect(await post({ rowId: "done", action: "approve" })).toEqual({ status: 200, body: { ok: true, review: { state: "approved", by: { person: true }, at: 5 } } });
    expect(await post({ rowId: "done", action: "undo" })).toEqual({ status: 200, body: { ok: true } });
    expect(await post({ rowId: "done", action: "send-back", reason: "Fix the link" })).toMatchObject({ status: 200 });
    expect(await post({ rowId: "done", action: "send-back" })).toEqual({ status: 400, body: { error: "reason" } });
    expect(calls).toEqual([["approve", "done"], ["undo", "done"], ["send-back", "done", "Fix the link"], ["send-back", "done", ""]]);
  });

  it("refuses a malformed request before touching anything", async () => {
    const { post, calls } = serve();
    for (const body of [undefined, {}, { rowId: "done" }, { rowId: "done", action: "delete" }, { rowId: "done", action: "send-back", reason: 7 }]) {
      expect(await post(body)).toMatchObject({ status: 400 });
    }
    expect(await post({ rowId: "done", action: "approve" }, "GET")).toMatchObject({ status: 405 });
    expect(calls).toEqual([]);
  });

  it("answers as if the work did not exist to a reader who cannot open its conversation or the one it was asked in", async () => {
    for (const hidden of ["t-helper", "t-lead"]) {
      const { post, calls } = serve({ hidden: [hidden] });
      expect(await post({ rowId: "done", action: "approve" })).toEqual({ status: 404, body: { error: "No such work." } });
      expect(calls).toEqual([]);
    }
    expect(await serve().post({ rowId: "missing", action: "approve" })).toMatchObject({ status: 404 });
  });

  it("refuses one who may not act on the request it was asked in", async () => {
    const asked: string[] = [];
    const { post, calls } = serve({ refusal: (_auth, threadId) => { asked.push(threadId); return "Only the person who asked can do that."; } });
    expect(await post({ rowId: "done", action: "approve" })).toEqual({ status: 403, body: { error: "Only the person who asked can do that.", code: "review_not_yours" } });
    expect(asked).toEqual(["t-lead"]);
    expect(calls).toEqual([]);
  });

  it("names the signed-in person, such as an admin who did not ask for the work, who sends it back", async () => {
    const { post, calls } = serve({ personOf: () => ({ name: "Dana Admin" }) });
    expect(await post({ rowId: "done", action: "send-back", reason: "Use the new logo" })).toMatchObject({ status: 200 });
    expect(calls).toEqual([["send-back", "done", "Use the new logo", { name: "Dana Admin" }]]);
  });
});

describe("the qa_review tool's route", () => {
  function tool(handed: string | undefined) {
    const verdicts: unknown[][] = [];
    const deps: QaReviewToolDeps = {
      reviews: {
        checkedBy: (qaRowId) => (qaRowId === "qa-row" ? "done" : undefined),
        verdict: (qaRowId, botId, verdict) => { verdicts.push([qaRowId, botId, verdict]); return { ok: true, review: undefined }; },
      },
      requireActive: () => {},
      botId: () => "qa",
      handedRow: () => handed,
      readBody: async () => undefined,
    };
    const call = async (body: unknown) => {
      const sent = recordedResponse();
      const route = createQaReviewToolRoutes({ ...deps, readBody: async () => body });
      const ctx = { res: sent.res, path: "/api/internal/qa-review", method: "POST", json: sent.json } as unknown as RouteContext;
      await route(ctx);
      return { status: sent.status, body: sent.body };
    };
    return { call, verdicts };
  }

  it("records the verdict of the turn that was handed the work, with the checks it can show", async () => {
    const { call, verdicts } = tool("qa-row");
    const checks = [{ text: "Saves load", state: "pass" }, { text: "", state: "pass" }, { text: "Odd", state: "maybe" }];
    expect(await call({ row_id: "done", verdict: "sent-back", reason: "Fix the save", checks })).toEqual({ status: 200, body: { text: expect.stringContaining("Sent back") } });
    expect(await call({ verdict: "approved" })).toEqual({ status: 200, body: { text: expect.stringContaining("Approved") } });
    expect(verdicts).toEqual([
      ["qa-row", "qa", { verdict: "sent-back", reason: "Fix the save", checks: [{ text: "Saves load", state: "pass" }] }],
      ["qa-row", "qa", { verdict: "approved" }],
    ]);
  });

  it("refuses a turn that was handed nothing, a verdict on other work, and a malformed call", async () => {
    expect(await tool(undefined).call({ verdict: "approved" })).toMatchObject({ status: 403 });
    const { call, verdicts } = tool("qa-row");
    expect(await call({ row_id: "other", verdict: "approved" })).toMatchObject({ status: 403 });
    for (const body of [undefined, { verdict: "maybe" }, { verdict: "approved", reason: 3 }, { verdict: "approved", row_id: 4 }]) {
      expect(await call(body)).toMatchObject({ status: 400 });
    }
    expect(verdicts).toEqual([]);
  });
});
