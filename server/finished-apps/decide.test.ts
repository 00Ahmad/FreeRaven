import { describe, expect, it } from "vitest";
import type { PublishedPageRecord } from "../pages/store.ts";
import { decide, type KnownApps } from "./decide.ts";

const page = (over: Partial<PublishedPageRecord> = {}): PublishedPageRecord => ({
  pageId: "p1", url: "http://127.0.0.1/p1/", title: "STARCADE", botId: "lead", source: "/work/site", visibility: "owner",
  cards: [{ threadId: "t-lead", messageId: "m1" }], createdAt: 1, updatedAt: 1, ...over,
});
const entry = { botId: "lead", project: "/work", pageId: "p1", fingerprint: "one" };
const known = (over: Partial<KnownApps> = {}): KnownApps => ({
  entry: null, pages: [], folders: ["/work", "/work/site"], title: "STARCADE", fingerprint: "two", workThreads: new Set(["t-lead", "t-raven"]), cards: [], ...over,
});

describe("what happens to a finished site", () => {
  it("adds one nobody has seen, updates its own page, and leaves an unchanged one alone", () => {
    expect(decide(known())).toEqual({ do: "add" });
    expect(decide(known({ entry, pages: [page()] }))).toEqual({ do: "update", page: page() });
    expect(decide(known({ entry, pages: [page()], fingerprint: "one" }))).toEqual({ do: "nothing" });
  });

  it("recognises a page another bot published for this work under the same name, or from the same folder", () => {
    const copy = page({ botId: "raven", source: "/raven/starcade", title: "Starcade", cards: [{ threadId: "t-raven", messageId: "m2" }] });
    expect(decide(known({ pages: [copy] }))).toEqual({ do: "update", page: copy });
    expect(decide(known({ pages: [{ ...copy, cards: [{ threadId: "t-other", messageId: "m3" }] }] }))).toEqual({ do: "add" });
    expect(decide(known({ title: "Another name", pages: [page()] }))).toEqual({ do: "update", page: page() });
  });

  it("never touches a page that is online or keeps itself up to date", () => {
    const { visibility: _owner, ...online } = page();
    expect(decide(known({ entry, pages: [online] }))).toEqual({ do: "nothing" });
    expect(decide(known({ entry, pages: [page({ live: true })] }))).toEqual({ do: "nothing" });
  });

  it("keeps a removed app removed until a bot publishes it again", () => {
    expect(decide(known({ entry }))).toEqual({ do: "nothing" });
    expect(decide(known({ cards: [{ state: "unpublished", title: "starcade" }] }))).toEqual({ do: "nothing" });
    expect(decide(known({ cards: [{ state: "unpublished", title: "Something else" }] }))).toEqual({ do: "add" });
    const again = page({ pageId: "p2" });
    expect(decide(known({ entry, pages: [again], cards: [{ state: "unpublished", title: "STARCADE" }] }))).toEqual({ do: "update", page: again });
  });

  it("adds a site that could not be added before", () => {
    expect(decide(known({ entry: { botId: "lead", project: "/work", told: "tooBig" } }))).toEqual({ do: "add" });
  });
});
