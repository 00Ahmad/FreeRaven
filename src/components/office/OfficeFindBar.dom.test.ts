// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { officeWorkFixture } from "@/lib/office/office-work-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ view: null as unknown }));
vi.mock("@/state/store", async (original) => ({ ...await original<object>(), api: async (path: string) => path.startsWith("/api/work") ? structuredClone(fixture.view) : {} }));
vi.mock("../lazy-screens", () => ({ TeamMapPage: () => null, WorkPage: () => null, ProjectMapPage: () => null }));
vi.mock("./task-panel/TaskPanel", () => ({ TaskPanel: () => null }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeViews } = await import("./OfficeViews");
const { forgetOfficeChoice } = await import("@/lib/office/view-choice");
const { forgetOfficeFind, officeFind, reportFound, OFFICE_FILTERS_KEY } = await import("@/lib/office/office-find-store");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, section: string): Bot => ({
  id, threadId: `thread-${id}`, name: id, title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section,
} as unknown as Bot);
const state = { ...initialState, bots: [bot("rex", "Game development"), bot("maya", "Marketing")], sections: ["Game development", "Marketing"] } as AppState;
let host: HTMLDivElement, root: Root;

beforeEach(() => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  forgetOfficeFind();
  fixture.view = officeWorkFixture();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; forgetOfficeFind(); });

const draw = () => act(async () => {
  root.render(createElement(BotEditorStore, { value: { state, dispatch: vi.fn(), flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} }, children: createElement(OfficeViews, { view: "work" }) }));
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const input = () => host.querySelector<HTMLInputElement>("[data-office-find-input]")!;
const chip = (key: string) => host.querySelector<HTMLButtonElement>(`[data-office-chip="${key}"]`)!;
const key = (target: EventTarget, init: KeyboardEventInit) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });
function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("finds with Ctrl F, steps with Enter and Shift Enter, and clears with Escape", async () => {
  await draw();
  const shortcut = new KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true });
  act(() => { window.dispatchEvent(shortcut); });
  expect(shortcut.defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(input());

  type("level");
  expect(officeFind().query).toBe("level");
  act(() => reportFound(3));
  expect(host.querySelector("[data-office-find-count]")!.textContent).toBe("1 of 3");
  await key(input(), { key: "Enter" });
  await key(input(), { key: "Enter" });
  expect(host.querySelector("[data-office-find-count]")!.textContent).toBe("3 of 3");
  await key(input(), { key: "Enter", shiftKey: true });
  await key(input(), { key: "Enter", shiftKey: true });
  await key(input(), { key: "Enter", shiftKey: true });
  expect(host.querySelector("[data-office-find-count]")!.textContent).toBe("3 of 3");

  act(() => reportFound(0));
  expect(host.querySelector("[data-office-find-count]")!.textContent).toBe("No matches");
  await key(input(), { key: "Escape" });
  expect(officeFind().query).toBe("");
  expect(input().value).toBe("");
});

it("counts each status and keeps the picked chips for the department", async () => {
  await draw();
  expect(chip("all").getAttribute("aria-pressed")).toBe("true");
  expect(chip("needs-you").textContent).toBe("Needs you2");
  expect(chip("failed").textContent).toBe("Failed1");

  act(() => chip("failed").click());
  expect(chip("failed").getAttribute("aria-pressed")).toBe("true");
  expect(chip("all").getAttribute("aria-pressed")).toBe("false");
  expect(JSON.parse(localStorage.getItem(OFFICE_FILTERS_KEY)!)).toEqual({ "*": ["failed"] });

  act(() => chip("all").click());
  expect(chip("failed").getAttribute("aria-pressed")).toBe("false");
  expect(localStorage.getItem(OFFICE_FILTERS_KEY)).toBe("{}");
});
