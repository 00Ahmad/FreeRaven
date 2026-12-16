// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CloudFilesState } from "@/lib/cloud-files";
import { setLocale } from "@/lib/i18n";
import { BotEditorStore, initialState, type AppState, type useStore } from "@/state/store";

import { SidebarPlaces } from "./SidebarPlaces";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const files = (phase: CloudFilesState["phase"]): CloudFilesState =>
  ({ phase, lastSyncedAt: null, disk: null, shared: [], outputs: { enabled: false, dir: "", folders: 0, problem: null } });
let host: HTMLDivElement, root: Root;
const dispatch = vi.fn();
function myCloud(phase: CloudFilesState["phase"]) {
  window.ogb = { cloudAccount: { files: { state: vi.fn().mockResolvedValue(files(phase)), onState: () => () => {} } } } as unknown as typeof window.ogb;
}
async function render(state: Partial<AppState> = {}, { withFiles = true } = {}) {
  const store = { state: { ...initialState, ...state }, dispatch } as unknown as ReturnType<typeof useStore>;
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(createElement(BotEditorStore, { value: store, children: createElement(SidebarPlaces, { withFiles }) })));
}
const place = (id: string) => host.querySelector<HTMLButtonElement>(`[data-sidebar-nav="${id}"]`);
const order = () => [...host.querySelectorAll("[data-sidebar-nav]")].map((row) => row.getAttribute("data-sidebar-nav"));

beforeEach(() => {
  setLocale("en");
  dispatch.mockReset();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete window.ogb; });

it("lists Work, then Files once My Cloud is Ready, as labelled rows; Automations and Apps are in the Tools popup", async () => {
  myCloud("idle");
  await render();
  expect(order()).toEqual(["work", "files"]);
  expect([...host.querySelectorAll("[data-sidebar-nav]")].map((row) => row.textContent)).toEqual(["Work", "Files"]);
});

it("lists only Work in Simple mode, even with a Ready My Cloud", async () => {
  myCloud("idle");
  await render({}, { withFiles: false });
  expect(order()).toEqual(["work"]);
});

it("lists only Work without a Ready My Cloud", async () => {
  await render();
  expect(order()).toEqual(["work"]);
});

it("opens Work through the store and marks it current while it is open", async () => {
  await render();
  act(() => place("work")!.click());
  expect(dispatch).toHaveBeenLastCalledWith({ type: "showWork" });
  expect(place("work")!.hasAttribute("aria-current")).toBe(false);
  await render({ activeView: "work" });
  expect(place("work")!.getAttribute("aria-current")).toBe("page");
});

it("opens Files through the store, as the row it replaces did", async () => {
  myCloud("idle");
  await render();
  act(() => place("files")!.click());
  expect(dispatch).toHaveBeenLastCalledWith({ type: "showFiles" });
});

it("marks Files current while it is open", async () => {
  myCloud("idle");
  await render({ activeView: "files" });
  expect(place("files")!.getAttribute("aria-current")).toBe("page");
  await render({ activeView: "routines" });
  expect(place("files")!.hasAttribute("aria-current")).toBe(false);
});

it("leaves Automations, Apps, their tour anchors and Automations' dot to the Tools popup", async () => {
  myCloud("idle");
  const routines = [{ id: "daily", name: "Daily", botId: "scout", enabled: true }] as unknown as AppState["routines"];
  const bots = [{ id: "scout" }] as unknown as AppState["bots"];
  await render({ routines, bots, routineRuns: [{ id: "r", routineId: "daily", status: "failed", scheduledFor: 1 }] as unknown as AppState["routineRuns"] });
  expect(place("automations")).toBeNull();
  expect(place("apps")).toBeNull();
  expect(host.querySelector('[data-tour="nav-automations"], [data-tour="nav-apps"]')).toBeNull();
  expect(host.querySelector('[data-testid="routines-attention"]')).toBeNull();
});
