// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LiveFrameListener } from "@/lib/live-events";
import { NOT_MODIFIED, type ReadVersion } from "@/state/api";

interface Call { path: string; version: ReadVersion; signal: AbortSignal; answer: (body: unknown, etag?: string) => void; notModified: () => void; fail: () => void }
const fixture = vi.hoisted(() => ({ calls: [] as Call[], listeners: new Set<LiveFrameListener>() }));
vi.mock("@/state/store", async (original) => ({
  ...await original<object>(),
  api: (path: string, init: { version: ReadVersion; signal: AbortSignal }) => new Promise((resolve, reject) => {
    const fail = () => reject(new Error("offline"));
    init.signal.addEventListener("abort", fail);
    fixture.calls.push({
      path, version: init.version, signal: init.signal, fail,
      answer: (body, etag) => { init.version.etag = etag ?? null; resolve(body); },
      notModified: () => resolve(NOT_MODIFIED),
    });
  }),
}));
vi.mock("@/lib/live-events", () => ({
  listenLiveFrames: (listener: LiveFrameListener) => { fixture.listeners.add(listener); return () => fixture.listeners.delete(listener); },
}));

const { useLiveRead, LIVE_POLL_MS, LIVE_READ_TIMEOUT_MS } = await import("./use-live-read");
type Read = ReturnType<typeof useLiveRead<{ n: number }>>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root, seen: Read, renders: number;

function Probe({ path }: { path: string }) {
  seen = useLiveRead<{ n: number }>(path);
  renders++;
  return null;
}
const draw = (path = "/api/work") => act(() => root.render(createElement(Probe, { path })));
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const last = () => fixture.calls.at(-1)!;
const tick = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); for (let i = 0; i < 5; i++) await Promise.resolve(); });
const push = (kind: string) => act(() => { for (const listener of fixture.listeners) listener.onFrame({ kind } as never); });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  fixture.calls = [];
  fixture.listeners.clear();
  renders = 0;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); document.body.innerHTML = ""; });

it("sends one read at a time and asks once more for whatever came in meanwhile", async () => {
  await draw();
  await tick(LIVE_POLL_MS);
  push("work.changed");
  await tick(LIVE_POLL_MS);
  expect(fixture.calls).toHaveLength(1);
  last().answer({ n: 1 });
  await settle();
  expect(fixture.calls).toHaveLength(2);
  expect(seen.data).toEqual({ n: 1 });
});

it("gives up on a read that does not answer in time and shows the data as stale", async () => {
  await draw();
  last().answer({ n: 1 });
  await settle();
  await tick(LIVE_POLL_MS);
  const hanging = last();
  await tick(LIVE_READ_TIMEOUT_MS);
  expect(hanging.signal.aborted).toBe(true);
  expect(seen).toMatchObject({ data: { n: 1 }, stale: true, problem: true });
});

it("sends the ETag back and keeps what it has on a 304", async () => {
  await draw();
  last().answer({ n: 1 }, 'W/"1"');
  await settle();
  const held = seen.data;
  await tick(LIVE_POLL_MS);
  expect(last().version.etag).toBe('W/"1"');
  last().notModified();
  await settle();
  expect(seen.data).toBe(held);
});

it("re-reads at once on the push, and ignores other frames", async () => {
  await draw();
  last().answer({ n: 1 });
  await settle();
  push("screen");
  expect(fixture.calls).toHaveLength(1);
  push("work.changed");
  expect(fixture.calls).toHaveLength(2);
});

it("drops a reply that comes back after a newer one", async () => {
  await draw("/api/work?range=week");
  const old = last();
  await draw("/api/work?range=month");
  last().answer({ n: 2 });
  await settle();
  old.answer({ n: 1 });
  await settle();
  expect(seen.data).toEqual({ n: 2 });
  await tick(LIVE_POLL_MS);
  const slow = last();
  await act(() => seen.refresh());
  await settle();
  expect(seen.stale).toBe(false);
  last().answer({ n: 3 });
  slow.answer({ n: 4 });
  await settle();
  expect(seen).toMatchObject({ data: { n: 3 }, stale: false });
});

it("tells of an outage once, keeps it away once dismissed, and clears it on recovery", async () => {
  await draw();
  last().answer({ n: 1 });
  await settle();
  await tick(LIVE_POLL_MS);
  last().fail();
  await settle();
  expect(seen).toMatchObject({ stale: true, problem: true, answeredAt: expect.any(Number) });
  await act(() => seen.dismiss());
  for (let i = 0; i < 3; i++) { await tick(LIVE_POLL_MS); last().fail(); await settle(); }
  expect(seen).toMatchObject({ stale: true, problem: false });
  await tick(LIVE_POLL_MS);
  last().answer({ n: 1 });
  await settle();
  expect(seen).toMatchObject({ data: { n: 1 }, stale: false, problem: false });
  await tick(LIVE_POLL_MS);
  last().fail();
  await settle();
  expect(seen.problem).toBe(true);
});

it("does not re-render when the reply has not changed, or when an outage goes on", async () => {
  await draw();
  last().answer({ n: 1 });
  await settle();
  const before = renders;
  for (let i = 0; i < 3; i++) { await tick(LIVE_POLL_MS); last().answer({ n: 1 }); await settle(); }
  expect(renders).toBe(before);
  await tick(LIVE_POLL_MS);
  last().fail();
  await settle();
  const failing = renders;
  for (let i = 0; i < 3; i++) { await tick(LIVE_POLL_MS); last().fail(); await settle(); }
  expect(renders).toBe(failing);
  await tick(LIVE_POLL_MS);
  last().answer({ n: 2 });
  await settle();
  expect(renders).toBe(failing + 1);
  expect(seen.data).toEqual({ n: 2 });
});

it("polls only while the page shows, and reads as soon as it shows again", async () => {
  await draw();
  last().answer({ n: 1 });
  await settle();
  const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  await tick(LIVE_POLL_MS * 3);
  expect(fixture.calls).toHaveLength(1);
  hidden.mockReturnValue("visible");
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(fixture.calls).toHaveLength(2);
  hidden.mockRestore();
});
