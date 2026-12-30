// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => {
  let value: { state: AppState; dispatch: (action: unknown) => void } | null = null;
  const listeners = new Set<() => void>();
  const dispatch = vi.fn();
  return {
    dispatch,
    get value() { return value!; },
    set(state: AppState) { value = { state, dispatch }; for (const listener of listeners) listener(); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    teamMap: { collaborations: [], queued: [], running: [] } as object,
  };
});

async function fakeApi(path: string) {
  if (path.startsWith("/.well-known/freeraven/environment")) return { environmentId: "fixture" };
  if (path.startsWith("/api/team-map")) return structuredClone(fixture.teamMap);
  if (path.startsWith("/api/work")) return { now: Date.now(), goals: [] };
  if (path.startsWith("/api/computers/frames")) return { computers: [], configured: true, available: true, now: Date.now() };
  if (path.startsWith("/api/team-computers")) return { computers: [], configured: true };
  return {};
}

vi.mock("@/state/store", async (original) => {
  const actual = await original<typeof import("@/state/store")>();
  const { useSyncExternalStore } = await import("react");
  return { ...actual, api: fakeApi, useStore: () => useSyncExternalStore(fixture.subscribe, () => fixture.value) };
});
vi.mock("@/state/api", async (original) => ({ ...await original<object>(), api: fakeApi }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));
vi.mock("./DesktopCapabilities", () => ({
  useDesktopCapabilities: () => ({ capabilities: { dictation: { available: false } } }),
  useCaptionChrome: () => ({}),
}));

const { initialState } = await import("@/state/store");
const { TeamMapPage } = await import("./TeamMapPage");
const { OfficeProvider } = await import("./office/office-context");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, extra: Partial<Bot> = {}): Bot => ({
  id, threadId: `thread-${id}`, name: id, title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section: "Sales", ...extra,
} as Bot);
class FixtureResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
let container: HTMLDivElement, root: Root;

beforeEach(() => {
  setLocale("en");
  vi.stubGlobal("ResizeObserver", FixtureResizeObserver);
  fixture.dispatch.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function open(teamMap: object) {
  fixture.teamMap = { collaborations: [], queued: [], running: [], ...teamMap };
  fixture.set({ ...initialState, bots: [bot("ana", { busy: true }), bot("ben", { busy: true })], sections: ["Sales"] });
  act(() => root.unmount());
  root = createRoot(container);
  await act(async () => { root.render(createElement(OfficeProvider, null, createElement(TeamMapPage))); await new Promise((resolve) => setTimeout(resolve, 20)); });
}
const card = (id: string) => container.querySelector(`[data-bot-id="${id}"]`)!.closest("article")!;

it("shows ↳ and the task on the card of a bot the reader may open, with a progress bar when its plan has steps", async () => {
  await open({ tasks: [{ botId: "ana", threadId: "thread-ana", task: "Draft the launch post", plan: { done: 1, total: 4 } }] });
  const line = card("ana").querySelector<HTMLElement>("[data-bot-task]")!;
  expect(line.textContent).toBe("↳ Draft the launch post, 1 of 4 done");
  expect(line.title).toBe("Draft the launch post");
  expect(card("ana").querySelector("[data-bot-id]")!.getAttribute("aria-describedby")).toBe(line.id);
  const bar = card("ana").querySelector<HTMLElement>("[data-bot-task-progress] > span")!;
  expect(bar.style.width).toBe("25%");
});

it("draws no task line or bar on a card the server sent no task for, as on today's map", async () => {
  await open({ tasks: [{ botId: "ana", threadId: "thread-ana", task: "Draft the launch post" }] });
  expect(card("ana").querySelector("[data-bot-task]")).not.toBeNull();
  expect(card("ana").querySelector("[data-bot-task-progress]")).toBeNull();
  expect(card("ben").querySelector("[data-bot-task]")).toBeNull();
  expect(card("ben").querySelector("[data-bot-id]")!.hasAttribute("aria-describedby")).toBe(false);
  await open({});
  expect(container.querySelector("[data-bot-task]")).toBeNull();
});

it("names each card for a screen reader with its status and what it is on", async () => {
  await open({ tasks: [{ botId: "ana", threadId: "thread-ana", task: "Draft the launch post" }] });
  expect(card("ana").getAttribute("aria-label")).toBe("ana, Working: Draft the launch post");
  expect(card("ben").getAttribute("aria-label")).toBe("ben, Working");
});
