import { afterEach, expect, it, vi } from "vitest";
import { NOT_MODIFIED, type ReadVersion } from "./api";
import { api } from "./store";

afterEach(() => { vi.unstubAllGlobals(); });

it("sends the ETag it holds, keeps the new one, and answers a 304 with NOT_MODIFIED", async () => {
  const replies = [
    new Response(JSON.stringify({ n: 1 }), { status: 200, headers: { etag: 'W/"1"' } }),
    new Response(null, { status: 304 }),
    new Response(JSON.stringify({ error: "down" }), { status: 503 }),
  ];
  const fetch = vi.fn(async (_path: string, _init?: RequestInit) => replies.shift()!);
  vi.stubGlobal("fetch", fetch);
  const version: ReadVersion = { etag: null };
  expect(await api("/api/work", { version })).toEqual({ n: 1 });
  expect(version.etag).toBe('W/"1"');
  expect(await api("/api/work", { version })).toBe(NOT_MODIFIED);
  await expect(api("/api/work", { version })).rejects.toMatchObject({ status: 503 });
  expect(version.etag).toBeNull();
  const sent = fetch.mock.calls.map(([, init]) => new Headers(init?.headers).get("if-none-match"));
  expect(sent).toEqual([null, 'W/"1"', 'W/"1"']);
});

it("leaves a read without a version as it was", async () => {
  vi.stubGlobal("fetch", vi.fn(async (_path: string, init?: RequestInit) => {
    expect(new Headers(init?.headers).has("if-none-match")).toBe(false);
    return new Response(null, { status: 304 });
  }));
  await expect(api("/api/work")).rejects.toMatchObject({ status: 304 });
});
