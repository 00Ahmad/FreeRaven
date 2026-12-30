// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveReadNotice, updatedLabel } from "./LiveReadNotice";
import type { LiveRead } from "./use-live-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;

const read = (patch: Partial<LiveRead<unknown>> = {}): LiveRead<unknown> => ({
  data: {}, readAt: 0, stale: false, answeredAt: null, problem: false, refresh: vi.fn(), dismiss: vi.fn(), ...patch,
});
const draw = (reads: LiveRead<unknown>[]) => act(() => root.render(createElement(LiveReadNotice, { reads })));
const updated = () => host.querySelector<HTMLElement>("[data-live-updated]");
const alert = () => host.querySelector<HTMLElement>("[role=alert]");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

it("says the page is current while every read answers", async () => {
  await draw([read(), read()]);
  expect([updated()!.textContent, updated()!.dataset.liveUpdated, alert()]).toEqual(["Updated just now", "current", null]);
});

it("says nothing about freshness before anything was read", async () => {
  await draw([read({ data: null })]);
  expect(updated()).toBeNull();
});

it("tells how old the page is when a read fails, from the oldest answer, and offers one Try again", async () => {
  const now = Date.now();
  const reads = [read({ stale: true, problem: true, answeredAt: now - 4 * 60_000 }), read({ stale: true, problem: true, answeredAt: now - 60_000 }), read()];
  await draw(reads);
  expect([updated()!.textContent, updated()!.dataset.liveUpdated]).toEqual(["Updated 4 min ago", "stale"]);
  expect(alert()!.textContent).toBe("Can't reach FreeRaven right now. This is how things looked 4 minutes ago; live states are greyed out.Try again");
  await act(() => alert()!.querySelector("button")!.click());
  expect(reads.map((each) => (each.refresh as ReturnType<typeof vi.fn>).mock.calls.length)).toEqual([1, 1, 1]);
  await act(() => alert()!.querySelector<HTMLElement>("button[aria-label=Close]")!.click());
  expect(reads.map((each) => (each.dismiss as ReturnType<typeof vi.fn>).mock.calls.length)).toEqual([1, 1, 1]);
});

it("keeps the stale time in the header once the warning is put away", async () => {
  await draw([read({ stale: true, problem: false, answeredAt: Date.now() - 2 * 60_000 })]);
  expect([updated()!.textContent, alert()]).toEqual(["Updated 2 min ago", null]);
});

it("counts in hours after an hour", () => {
  expect(updatedLabel(0, 3 * 3_600_000 + 59_000)).toBe("Updated 3 h ago");
  expect(updatedLabel(undefined, 3 * 3_600_000)).toBe("Updated just now");
});
