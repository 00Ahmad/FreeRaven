import { describe, expect, it } from "vitest";

import type { RequestAuth } from "../request-auth.ts";
import type { SessionRecord } from "../sessions.ts";
import { recordedResponse } from "../testing/route-response.ts";
import { createVersionedReads, ifNoneMatches, readerKey } from "./versioned-read.ts";

const session = (id: string, scopes: RequestAuth["scopes"] = ["client"]): RequestAuth =>
  ({ kind: "session", session: { id } as SessionRecord, via: "bearer", scopes });

function rig(maxAgeMs = 1_000, limit = 10) {
  let generation = 0;
  let clock = 0;
  let computed = 0;
  const reads = createVersionedReads({ generation: () => generation, now: () => clock, maxAgeMs, limit });
  const get = (key: string, ifNoneMatch?: string, view: () => unknown = () => ({ n: generation })) => {
    const sent = recordedResponse();
    reads.answer({ req: { headers: ifNoneMatch ? { "if-none-match": ifNoneMatch } : {} }, res: sent.res, json: sent.json }, {
      key, compute: () => { computed += 1; return view(); },
    });
    return sent;
  };
  return { get, bump: () => { generation += 1; }, tick: (ms: number) => { clock += ms; }, computed: () => computed };
}

describe("versioned reads", () => {
  it("answers 304 with no body when the reader holds the current version, without working the view out again", () => {
    const { get, computed } = rig();
    const first = get("bob");
    expect(first.status).toBe(200);
    expect(first.headers.etag).toMatch(/^W\/"[\w-]+"$/);
    expect(first.headers["cache-control"]).toBe("private, no-cache");
    const again = get("bob", first.headers.etag);
    expect(again).toMatchObject({ status: 304, ended: true, headers: { etag: first.headers.etag } });
    expect("body" in again).toBe(false);
    expect(computed()).toBe(1);
  });

  it("works the view out again after a change, with a new version when the view differs", () => {
    const { get, bump, computed } = rig();
    const first = get("bob");
    bump();
    const changed = get("bob", first.headers.etag);
    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ n: 1 });
    expect(changed.headers.etag).not.toBe(first.headers.etag);
    expect(computed()).toBe(2);
  });

  it("keeps the version and answers 304 when a change left this reader's view the same", () => {
    const { get, bump } = rig();
    const first = get("bob", undefined, () => ({ same: true }));
    bump();
    expect(get("bob", first.headers.etag, () => ({ same: true })).status).toBe(304);
  });

  it("works the view out again once it is older than its age limit, with no change", () => {
    const { get, tick, computed } = rig(1_000);
    const first = get("bob");
    tick(999);
    get("bob", first.headers.etag);
    expect(computed()).toBe(1);
    tick(1);
    expect(get("bob", first.headers.etag).status).toBe(304);
    expect(computed()).toBe(2);
  });

  it("gives two readers of the same view different versions, so neither's tag answers the other", () => {
    const { get } = rig();
    const bob = get("bob", undefined, () => ({ rows: [] }));
    const ann = get("ann", undefined, () => ({ rows: [] }));
    expect(bob.headers.etag).not.toBe(ann.headers.etag);
    expect(get("ann", bob.headers.etag, () => ({ rows: [] })).status).toBe(200);
  });

  it("takes the version over what `versioned` keeps and sends the body as `stamp` makes it", () => {
    let clock = 5;
    const reads = createVersionedReads({ generation: () => 0, now: () => clock, maxAgeMs: 10 });
    const answer = (ifNoneMatch?: string) => {
      const sent = recordedResponse();
      reads.answer({ req: { headers: ifNoneMatch ? { "if-none-match": ifNoneMatch } : {} }, res: sent.res, json: sent.json }, {
        key: "bob", compute: () => ({ now: clock, rows: [1] }),
        versioned: (view) => ({ ...view, now: 0 }), stamp: (view, at) => ({ ...view, now: at }),
      });
      return sent;
    };
    const first = answer();
    clock = 9;
    expect(answer()).toMatchObject({ status: 200, body: { now: 9, rows: [1] } });
    clock = 20;
    expect(answer(first.headers.etag).status).toBe(304);
  });

  it("forgets the least recently read view past its limit", () => {
    const { get, computed } = rig(1_000, 2);
    get("a");
    get("b");
    get("a");
    get("c");
    get("a");
    expect(computed()).toBe(3);
    get("b");
    expect(computed()).toBe(4);
  });
});

describe("If-None-Match", () => {
  it("matches a listed tag, weak or strong, and any tag for *", () => {
    expect(ifNoneMatches('W/"x"', 'W/"x"')).toBe(true);
    expect(ifNoneMatches('"x"', 'W/"x"')).toBe(true);
    expect(ifNoneMatches('W/"a", W/"x"', 'W/"x"')).toBe(true);
    expect(ifNoneMatches("*", 'W/"x"')).toBe(true);
    expect(ifNoneMatches('W/"y"', 'W/"x"')).toBe(false);
    expect(ifNoneMatches(undefined, 'W/"x"')).toBe(false);
    expect(ifNoneMatches("", 'W/"x"')).toBe(false);
  });
});

describe("reader key", () => {
  it("differs by viewer, person, sign-in and scope, and is the same for the same reader", () => {
    const all = { kind: "all" as const };
    const bob = { kind: "member" as const, email: "bob@example.test" };
    const keys = [
      readerKey(session("s1"), all),
      readerKey(session("s1"), bob),
      readerKey(session("s2"), bob),
      readerKey(session("s2", ["client", "admin"]), bob),
      readerKey({ kind: "loopback", scopes: ["admin", "client"] }, all),
      readerKey({ kind: "loopback", scopes: ["client"], trust: "service" }, all),
      readerKey({ kind: "loopback", scopes: ["admin", "client"], companionDevice: "phone-1" }, all),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(readerKey(session("s1"), bob)).toBe(keys[1]);
  });
});
