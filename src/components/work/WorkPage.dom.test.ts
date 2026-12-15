// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OfficeGoal, OfficeWorkView } from "../../../shared/office-work";
import { setLocale } from "@/lib/i18n";

const fixture = vi.hoisted(() => ({
  view: null as unknown,
  fail: null as string | null,
  calls: [] as Array<{ path: string; init?: unknown }>,
  open: vi.fn(),
}));

vi.mock("@/state/store", async (original) => ({
  ...await original<object>(),
  api: async (path: string, init?: unknown) => {
    fixture.calls.push({ path, init });
    if (fixture.fail) throw new Error(fixture.fail);
    return structuredClone(fixture.view);
  },
}));
vi.mock("./use-open-work", () => ({ useOpenWork: () => fixture.open }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { WorkPage } = await import("./WorkPage");
const { WORK_POLL_MS } = await import("./use-office-work");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = 1_700_000_000_000;
const goal = (patch: Partial<OfficeGoal> = {}): OfficeGoal => ({
  id: "root", title: "Plan the launch", lead: { botId: "lead", name: "Atlas" }, threadId: "t-lead", startedAt: NOW - 120_000, state: "needs-you",
  counts: { "needs-you": 1, working: 1, waiting: 0, done: 1, failed: 0, stopped: 0 }, hidden: 0,
  rows: [
    { id: "root", botId: "lead", botName: "Atlas", threadId: "t-lead", task: "Plan the launch", state: "working", startedAt: NOW - 120_000 },
    { id: "q", botId: "scout", botName: "Scout", threadId: "t-scout", task: "Pick a date", state: "needs-you", question: "Tuesday or Friday?" },
    { id: "d", botId: "quill", botName: "Quill", threadId: "t-quill", task: "Write the post", state: "done", result: "Draft is ready.", finishedAt: NOW - 60_000 },
  ],
  ...patch,
});
let host: HTMLDivElement, root: Root;
const dispatch = vi.fn();

async function render(view: OfficeWorkView | null, fail: string | null = null) {
  fixture.view = view;
  fixture.fail = fail;
  const store = { state: initialState, dispatch } as never;
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => { root.render(createElement(BotEditorStore, { value: store, children: createElement(WorkPage) })); });
}
const text = (selector: string) => [...host.querySelectorAll(selector)].map((node) => node.textContent);

beforeEach(() => {
  setLocale("en");
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  fixture.calls = [];
  fixture.open.mockReset();
  dispatch.mockReset();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

it("names the page Work, under the office's name, with one block per goal", async () => {
  await render({ now: NOW, goals: [goal(), goal({ id: "root-2", title: "Tidy the inbox" })] });
  expect(host.querySelector("h1")!.textContent).toBe("Work");
  expect(host.querySelector("[data-office-name]")!.textContent).not.toBe("");
  expect(text("[data-work-goal] h2")).toEqual(["Plan the launch", "Tidy the inbox"]);
  const block = host.querySelector("[data-work-goal]")!;
  expect(block.getAttribute("aria-labelledby")).toBe(block.querySelector("h2")!.id);
  expect(block.textContent).toContain("Atlas");
  expect(block.querySelector("[role=img]")!.getAttribute("aria-label")).toBe("1 of 3 done");
});

it("lists rows under Needs you, Working and Done, with the question, the result and the matching action", async () => {
  await render({ now: NOW, goals: [goal()] });
  expect([...host.querySelectorAll("[data-work-section]")].map((section) => section.getAttribute("data-work-section"))).toEqual(["needs-you", "working", "done"]);
  const asked = host.querySelector('[data-work-row="q"]')!;
  expect(asked.textContent).toContain("Tuesday or Friday?");
  expect(asked.querySelector("button")!.textContent).toBe("Answer");
  const finished = host.querySelector('[data-work-row="d"]')!;
  expect(finished.textContent).toContain("Draft is ready.");
  act(() => finished.querySelector("button")!.click());
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "quill", threadId: "t-quill" });
  act(() => asked.querySelector("button")!.click());
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "scout", threadId: "t-scout" });
});

it("opens the lead's conversation from Open <lead>", async () => {
  await render({ now: NOW, goals: [goal()] });
  const button = [...host.querySelectorAll<HTMLButtonElement>("[data-work-goal] button")].find((each) => each.textContent?.includes("Atlas"))!;
  act(() => button.click());
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "lead", threadId: "t-lead" });
});

it("says how many rows are in chats the reader can't open, without describing them", async () => {
  await render({ now: NOW, goals: [goal({ hidden: 2 }), goal({ id: "root-2", hidden: 1 })] });
  expect(text("[data-work-hidden]")).toEqual(["2 more in chats you can't open", "1 more in a chat you can't open"]);
});

it("shows the empty state with no goals, and an alert with Try again when the read fails", async () => {
  await render({ now: NOW, goals: [] });
  expect(host.querySelector("[data-work-empty]")!.textContent).toBe("Work you ask your bots for shows here.");
  await render(null, "offline");
  expect(host.querySelector("[role=alert]")!.textContent).toContain("offline");
});

it("polls every 3 seconds in the background and stops when closed", async () => {
  await render({ now: NOW, goals: [] });
  expect(fixture.calls).toEqual([{ path: "/api/work", init: undefined }]);
  await act(async () => { vi.advanceTimersByTime(WORK_POLL_MS); });
  expect(fixture.calls.at(-1)).toEqual({ path: "/api/work", init: { background: true } });
  act(() => root.unmount());
  const seen = fixture.calls.length;
  vi.advanceTimersByTime(WORK_POLL_MS * 3);
  expect(fixture.calls).toHaveLength(seen);
  root = createRoot(host);
});
