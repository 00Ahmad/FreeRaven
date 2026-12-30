import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { QaCandidate } from "../../shared/qa-bot.ts";
import type { Assignment, Status } from "../runtime/types.ts";
import { createWorkReviews, REVIEW_KEPT_MS, REVIEWS_FILE, type WorkReviewsDeps } from "./reviews.ts";

const STARTED = 1_000_000;
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

const builder: QaCandidate = { id: "coder", name: "Coder", title: "Server engineer", section: "Dev" };
const qa: QaCandidate = { id: "qa", name: "QA & Verification", title: "QA engineer", section: "Dev" };
const lone: QaCandidate = { id: "lone", name: "Writer", title: "Writer", section: "Words" };

function fixture(bots: QaCandidate[] = [builder, qa], file: string | null = null) {
  let clock = STARTED, ids = 0;
  const rows = new Map<string, Assignment>();
  const handed: Array<{ parentId: string; botId: string; threadId: string; text: string; rework: boolean }> = [];
  let changes = 0;
  const later: Array<() => void> = [];
  const threads: string[] = [];
  const refusing = new Map<string, string>();
  const deps: WorkReviewsDeps = {
    file, now: () => clock, since: STARTED,
    bots: () => bots,
    row: (id) => rows.get(id),
    openQaThread: (bot, row) => { const id = `t-${bot.id}-${row.id}`; threads.push(id); return id; },
    followUp: (rowId, target, text, options) => {
      const refusal = refusing.get(target.botId);
      if (refusal) throw new Error(refusal);
      const parent = rows.get(rowId)!;
      handed.push({ parentId: rowId, botId: target.botId, threadId: target.threadId, text, rework: Boolean(options.rework) });
      const child = add({ parentId: parent.id, rootId: parent.rootId, botId: target.botId, threadId: target.threadId, rework: Boolean(options.rework) });
      return { id: child.id, status: child.status };
    },
    changed: () => { changes += 1; },
    later: (work) => { later.push(work); },
    log: () => {},
  };
  const reviews = createWorkReviews(deps);
  function add(over: { parentId?: string; rootId?: string; botId?: string; threadId?: string; rework?: boolean; status?: Status; mode?: "work" | "notify" }): Assignment {
    const id = `r${++ids}`;
    const row = {
      id, rootId: over.rootId ?? id, ...(over.parentId ? { parentId: over.parentId } : {}), status: over.status ?? "queued", mode: over.mode ?? "work",
      brief: `Brief of ${id}`, result: "", rework: over.rework ?? false, createdAt: ++clock,
      assignee: { botId: over.botId ?? builder.id, destination: { kind: "work_thread", threadId: over.threadId ?? "t-coder" } },
    } as Assignment;
    rows.set(id, row);
    reviews.seen(row);
    return row;
  }
  function set(id: string, status: Status): Assignment {
    clock += 10;
    const row = { ...rows.get(id)!, status, ...(status === "completed" || status === "failed" || status === "cancelled" ? { finishedAt: clock, result: `Finished ${id}` } : {}) };
    rows.set(id, row);
    reviews.seen(row);
    return row;
  }
  const flush = () => { for (const work of later.splice(0)) work(); };
  return { reviews, rows, add, set, flush, handed, threads, refusing, changes: () => changes, tick: (ms: number) => { clock += ms; } };
}

function doneHandOff(f: ReturnType<typeof fixture>) {
  const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
  const work = f.add({ parentId: root.id, rootId: root.id });
  f.set(work.id, "running");
  f.set(work.id, "completed");
  return work;
}

describe("done work in a department with a QA bot", () => {
  it("waits for QA, is handed to it, is checked, sent back, fixed in the same conversation and approved", () => {
    const f = fixture();
    const work = doneHandOff(f);
    expect(f.reviews.reviewOf(work.id)).toEqual({ state: "waiting", by: { botId: "qa", name: "QA & Verification" }, at: expect.any(Number) });
    expect(f.handed).toEqual([]);

    f.flush();
    expect(f.handed).toEqual([expect.objectContaining({ parentId: work.id, botId: "qa", threadId: `t-qa-${work.id}`, rework: false })]);
    expect(f.handed[0]!.text).toContain(`row_id "${work.id}"`);
    const check = [...f.rows.values()].at(-1)!;
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");

    f.set(check.id, "running");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("checking");

    const sent = f.reviews.verdict(check.id, "qa", { verdict: "sent-back", reason: "The save test fails", checks: [{ text: "Save test", state: "fail" }] });
    expect(sent).toEqual({ ok: true, review: expect.objectContaining({ state: "sent-back", reason: "The save test fails" }) });
    const fix = f.handed.at(-1)!;
    expect(fix).toEqual(expect.objectContaining({ parentId: work.id, botId: "coder", threadId: "t-coder", rework: true }));
    expect(fix.text).toContain("The save test fails");
    expect(fix.text).toContain("- [fail] Save test");
    const fixRow = [...f.rows.values()].at(-1)!;
    expect(f.reviews.fixOf(work.id)).toBe(fixRow.id);
    expect(f.reviews.reviewOf(fixRow.id)).toEqual(expect.objectContaining({ state: "sent-back", by: { botId: "qa", name: "QA & Verification" } }));

    f.set(check.id, "completed");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("sent-back");

    f.set(fixRow.id, "running");
    f.set(fixRow.id, "completed");
    expect(f.reviews.reviewOf(fixRow.id)?.state).toBe("waiting");
    f.flush();
    expect(f.handed.at(-1)).toEqual(expect.objectContaining({ parentId: fixRow.id, botId: "qa", threadId: `t-qa-${work.id}` }));
    expect(f.threads).toHaveLength(1);
    const recheck = [...f.rows.values()].at(-1)!;
    f.set(recheck.id, "running");
    expect(f.reviews.reviewOf(fixRow.id)?.state).toBe("checking");

    expect(f.reviews.verdict(recheck.id, "qa", { verdict: "approved", checks: [{ text: "Save test", state: "pass" }] })).toEqual({
      ok: true, review: { state: "approved", by: { botId: "qa", name: "QA & Verification" }, at: expect.any(Number), checks: [{ text: "Save test", state: "pass" }] },
    });
    expect(f.reviews.reviewOf(work.id)?.state).toBe("sent-back");
  });

  it("waits again when the QA turn ends without a verdict, and still takes one given later", () => {
    const f = fixture();
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.set(check.id, "running");
    f.set(check.id, "completed");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");
    expect(f.reviews.verdict(check.id, "qa", { verdict: "approved" })).toEqual({ ok: true, review: expect.objectContaining({ state: "approved" }) });
  });

  it("takes a new run in the QA conversation, once its check failed, as the check: checking while it runs, its verdict counts", () => {
    const f = fixture();
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.set(check.id, "running");
    f.set(check.id, "failed");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");

    const again = f.add({ botId: "qa", threadId: check.assignee.destination.threadId });
    expect(f.reviews.checkOf(again)).toBe(work.id);
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");
    f.set(again.id, "running");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("checking");
    expect(f.reviews.verdict(check.id, "qa", { verdict: "approved" }).ok).toBe(false);
    expect(f.reviews.verdict(again.id, "qa", { verdict: "approved" })).toEqual({ ok: true, review: expect.objectContaining({ state: "approved" }) });
  });

  it("drops the review when QA cannot be handed the work, held or past the depth limit, so the person approves it", () => {
    for (const refusal of ["qa is on hold", "Room handoff depth limit reached"]) {
      const f = fixture();
      f.refusing.set("qa", refusal);
      const work = doneHandOff(f);
      f.flush();
      expect(f.handed).toEqual([]);
      expect(f.reviews.reviewOf(work.id)).toBeUndefined();
      f.reviews.resume();
      f.flush();
      expect(f.handed).toEqual([]);
      expect(f.reviews.approve(work.id)).toEqual({ ok: true, review: expect.objectContaining({ state: "approved", by: { person: true } }) });
    }
  });

  it("takes no hand-off another bot sends into the QA conversation as the check", () => {
    const f = fixture();
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.set(check.id, "failed");
    const other = f.add({ botId: "lead", threadId: "t-lead-2", status: "running" });
    const handedIn = f.add({ parentId: other.id, rootId: other.id, botId: "qa", threadId: check.assignee.destination.threadId, status: "running" });
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");
    expect(f.reviews.verdict(handedIn.id, "qa", { verdict: "approved" }).ok).toBe(false);
  });

  it("waits again when a re-check ends without a verdict", () => {
    const f = fixture();
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.set(check.id, "failed");
    const again = f.add({ botId: "qa", threadId: check.assignee.destination.threadId, status: "running" });
    expect(f.reviews.reviewOf(work.id)?.state).toBe("checking");
    f.set(again.id, "completed");
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");
  });

  it("takes no other run as the check: while the check still runs, another bot's, another conversation's, or after a verdict", () => {
    const f = fixture([builder, qa, { id: "qa2", name: "QA two", section: "Dev" }]);
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    const threadId = check.assignee.destination.threadId;
    f.set(check.id, "running");
    const meanwhile = f.add({ botId: "qa", threadId, status: "running" });
    f.set(meanwhile.id, "completed");
    expect(f.reviews.verdict(check.id, "qa", { verdict: "approved" }).ok).toBe(true);
    f.set(check.id, "failed");
    for (const other of [f.add({ botId: "qa2", threadId, status: "running" }), f.add({ botId: "qa", threadId: "t-qa-elsewhere", status: "running" }), f.add({ botId: "qa", threadId, status: "running" })]) {
      expect(f.reviews.verdict(other.id, "qa", { verdict: "sent-back", reason: "late" }).ok).toBe(false);
    }
    expect(f.reviews.reviewOf(work.id)?.state).toBe("approved");
  });

  it("refuses a verdict from another bot, from a conversation checking nothing, and a second verdict", () => {
    const f = fixture([builder, qa, { id: "qa2", name: "QA two", section: "Dev" }]);
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    expect(f.reviews.verdict(check.id, "qa2", { verdict: "approved" })).toEqual({ ok: false, status: 403, error: expect.any(String) });
    expect(f.reviews.verdict(work.id, "qa", { verdict: "approved" })).toEqual({ ok: false, status: 404, error: expect.any(String) });
    expect(f.reviews.verdict(check.id, "qa", { verdict: "sent-back" })).toEqual({ ok: false, status: 400, error: expect.stringContaining("reason") });
    expect(f.reviews.verdict(check.id, "qa", { verdict: "approved" }).ok).toBe(true);
    expect(f.reviews.verdict(check.id, "qa", { verdict: "sent-back", reason: "late" })).toEqual({ ok: false, status: 409, error: expect.any(String) });
  });

  it("never reviews stopped or failed work, a person's own chat turn, a notice, work done before the server started, or the QA check itself", () => {
    const f = fixture();
    const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
    const stopped = f.add({ parentId: root.id, rootId: root.id });
    f.set(stopped.id, "cancelled");
    const failed = f.add({ parentId: root.id, rootId: root.id });
    f.set(failed.id, "failed");
    const notice = f.add({ parentId: root.id, rootId: root.id, mode: "notify" });
    f.set(notice.id, "completed");
    const chat = f.add({});
    f.set(chat.id, "completed");
    for (const row of [stopped, failed, notice, chat]) expect(f.reviews.reviewOf(row.id)).toBeUndefined();
    expect(f.reviews.approve(stopped.id)).toEqual({ ok: false, status: 409, error: expect.stringContaining("stopped") });

    const old = f.add({ parentId: root.id, rootId: root.id });
    f.rows.set(old.id, { ...old, status: "completed", finishedAt: STARTED - 1 });
    f.reviews.seen(f.rows.get(old.id)!);
    expect(f.reviews.reviewOf(old.id)).toBeUndefined();

    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.set(check.id, "completed");
    expect(f.reviews.reviewOf(check.id)).toBeUndefined();
    expect(f.reviews.approve(check.id)).toEqual({ ok: false, status: 409, error: expect.any(String) });
    expect(f.reviews.reviewOf(work.id)?.state).toBe("waiting");
  });

  it("drops the sent-back review of a fix that failed or was stopped", () => {
    const f = fixture();
    const work = doneHandOff(f);
    expect(f.reviews.sendBack(work.id, "Wrong file").ok).toBe(true);
    const fixRow = [...f.rows.values()].at(-1)!;
    expect(f.reviews.reviewOf(fixRow.id)?.state).toBe("sent-back");
    f.set(fixRow.id, "cancelled");
    expect(f.reviews.reviewOf(fixRow.id)).toBeUndefined();
    expect(f.reviews.reviewOf(work.id)).toEqual(expect.objectContaining({ state: "sent-back", by: { person: true }, reason: "Wrong file" }));
  });
});

describe("done work in a department with no QA bot", () => {
  it("has no review until the person approves it, and the person can take that back", () => {
    const f = fixture([lone, builder]);
    const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
    const work = f.add({ parentId: root.id, rootId: root.id, botId: "lone", threadId: "t-lone" });
    f.set(work.id, "completed");
    f.flush();
    expect(f.reviews.reviewOf(work.id)).toBeUndefined();
    expect(f.handed).toEqual([]);

    const changes = f.changes();
    expect(f.reviews.approve(work.id)).toEqual({ ok: true, review: { state: "approved", by: { person: true }, at: expect.any(Number) } });
    expect(f.changes()).toBe(changes + 1);
    expect(f.reviews.undo(work.id)).toEqual({ ok: true, review: undefined });
    expect(f.reviews.reviewOf(work.id)).toBeUndefined();
    expect(f.reviews.undo(work.id)).toEqual({ ok: false, status: 409, error: expect.any(String) });
  });

  it("names the person who sent it back, in the review and in the fix's brief", () => {
    const f = fixture([lone]);
    const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
    const work = f.add({ parentId: root.id, rootId: root.id, botId: "lone", threadId: "t-lone" });
    f.set(work.id, "completed");
    expect(f.reviews.sendBack(work.id, "Use the new logo", { name: "Dana Admin" })).toEqual({ ok: true, review: expect.objectContaining({ by: { person: true, name: "Dana Admin" } }) });
    expect(f.handed.at(-1)!.text).toMatch(/^Dana Admin sent your finished work back/);
  });

  it("is sent back by the person with a reason, and the fix has no review once it is done", () => {
    const f = fixture([lone]);
    const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
    const work = f.add({ parentId: root.id, rootId: root.id, botId: "lone", threadId: "t-lone" });
    f.set(work.id, "completed");
    expect(f.reviews.sendBack(work.id, "  ")).toEqual({ ok: false, status: 400, error: expect.any(String) });
    expect(f.reviews.sendBack(work.id, "Shorter, please")).toEqual({ ok: true, review: expect.objectContaining({ state: "sent-back", by: { person: true } }) });
    expect(f.handed.at(-1)).toEqual(expect.objectContaining({ botId: "lone", threadId: "t-lone", rework: true }));
    expect(f.reviews.sendBack(work.id, "Again")).toEqual({ ok: false, status: 409, error: expect.any(String) });
    expect(f.reviews.approve(work.id)).toEqual({ ok: false, status: 409, error: expect.any(String) });
    const fixRow = [...f.rows.values()].at(-1)!;
    f.set(fixRow.id, "completed");
    expect(f.reviews.reviewOf(fixRow.id)).toBeUndefined();
    expect(f.reviews.approve(fixRow.id).ok).toBe(true);
  });
});

describe("the person's approval over QA", () => {
  it("approves work QA is still waiting on, and Undo puts it back waiting", () => {
    const f = fixture();
    const work = doneHandOff(f);
    expect(f.reviews.approve(work.id)).toEqual({ ok: true, review: expect.objectContaining({ state: "approved", by: { person: true } }) });
    f.flush();
    expect(f.handed).toEqual([]);
    expect(f.reviews.undo(work.id)).toEqual({ ok: true, review: expect.objectContaining({ state: "waiting" }) });
  });

  it("cannot undo the QA bot's approval", () => {
    const f = fixture();
    const work = doneHandOff(f);
    f.flush();
    const check = [...f.rows.values()].at(-1)!;
    f.reviews.verdict(check.id, "qa", { verdict: "approved" });
    expect(f.reviews.undo(work.id)).toEqual({ ok: false, status: 409, error: expect.any(String) });
  });
});

describe("the reviews file", () => {
  const dir = () => { const made = mkdtempSync(join(tmpdir(), "fr-reviews-")); dirs.push(made); return made; };

  it("keeps reviews across a restart and hands on what was still waiting", () => {
    const file = join(dir(), REVIEWS_FILE);
    const first = fixture([builder, qa], file);
    const work = doneHandOff(first);
    const again = fixture([builder, qa], file);
    again.rows.set(work.id, first.rows.get(work.id)!);
    expect(again.reviews.reviewOf(work.id)?.state).toBe("waiting");
    again.reviews.resume();
    again.flush();
    expect(again.handed).toEqual([expect.objectContaining({ parentId: work.id, botId: "qa" })]);
  });

  it("reads a file a newer version wrote, with fields and states it does not know, and a data folder without one", () => {
    const folder = dir(), file = join(folder, REVIEWS_FILE);
    expect(fixture([builder, qa], file).reviews.reviewOf("a")).toBeUndefined();
    writeFileSync(file, JSON.stringify({
      version: 2, extra: true,
      reviews: {
        a: { state: "approved", by: { person: true }, at: STARTED, mood: "glad" },
        b: { state: "parked", at: STARTED },
        c: { state: "approved", at: STARTED - REVIEW_KEPT_MS - 1 },
        d: null,
      },
    }));
    const f = fixture([builder, qa], file);
    expect(f.reviews.reviewOf("a")).toEqual({ state: "approved", by: { person: true }, at: STARTED });
    for (const id of ["b", "c", "d"]) expect(f.reviews.reviewOf(id)).toBeUndefined();
    writeFileSync(file, "{ not json");
    expect(fixture([builder, qa], file).reviews.reviewOf("a")).toBeUndefined();
  });

  it("writes only what this version reads back", () => {
    const file = join(dir(), REVIEWS_FILE);
    const f = fixture([lone], file);
    const root = f.add({ botId: "lead", threadId: "t-lead", status: "running" });
    const work = f.add({ parentId: root.id, rootId: root.id, botId: "lone", threadId: "t-lone" });
    f.set(work.id, "completed");
    f.reviews.approve(work.id);
    const written = JSON.parse(readFileSync(file, "utf8"));
    expect(written).toEqual({ version: 1, reviews: { [work.id]: { state: "approved", by: { person: true }, at: expect.any(Number), before: null } } });
  });
});
