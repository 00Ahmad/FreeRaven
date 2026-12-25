// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { officeWorkFixture, NOW, row } from "@/lib/office/office-work-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ view: null as unknown, fail: null as string | null, calls: [] as string[], dispatch: vi.fn() }));
async function fakeApi(path: string) {
  fixture.calls.push(path);
  if (!path.startsWith("/api/work")) return {};
  if (fixture.fail) throw new Error(fixture.fail);
  return structuredClone(fixture.view);
}
vi.mock("@/state/store", async (original) => ({ ...await original<object>(), api: fakeApi }));
vi.mock("../lazy-screens", () => ({ TeamMapPage: () => null, WorkPage: () => null, ProjectMapPage: () => null }));
vi.mock("./task-panel/TaskPanel", () => ({ TaskPanel: () => null }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeViews } = await import("./OfficeViews");
const { OfficeProvider } = await import("./office-context");
const { AnswerButtons } = await import("./AnswerButtons");
const { StatusMark } = await import("./StatusMark");
const { chooseOffice, forgetOfficeChoice, officeChoice } = await import("@/lib/office/view-choice");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, section: string): Bot => ({
  id, threadId: `thread-${id}`, name: id, title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section,
} as unknown as Bot);
const state = { ...initialState, bots: [bot("rex", "Game development"), bot("audio", "Game development"), bot("maya", "Marketing")], sections: ["Game development", "Marketing"] } as AppState;
let host: HTMLDivElement, root: Root;

beforeEach(() => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  fixture.view = officeWorkFixture();
  fixture.fail = null;
  fixture.calls = [];
  fixture.dispatch.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

const draw = (element: ReturnType<typeof createElement>) => act(async () => {
  root.render(createElement(BotEditorStore, { value: { state, dispatch: fixture.dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} }, children: element }));
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const press = (element: Element | null | undefined) => act(async () => { (element as HTMLElement).click(); await new Promise((resolve) => setTimeout(resolve, 10)); });
const trigger = () => host.querySelector("[data-department]")!;
const item = (key: string) => document.querySelector(`[data-menu-key="${key}"]`);

it("shows every department until one is picked, then that one alone and who else is asking", async () => {
  await draw(createElement(OfficeViews, { view: "work" }));
  expect(trigger().textContent).toBe("All departments3 bots · 3 open goals");
  await press(trigger().closest("button"));
  expect(item("department:Game development")!.textContent).toContain("1 needs you");
  await press(item("department:Game development"));
  expect(officeChoice().department).toBe("Game development");
  expect(trigger().textContent).toBe("Game developmentMarketing needs you");
  const answered = officeWorkFixture();
  answered.goals.forEach((goal) => goal.rows.forEach((each) => { if (each.id === "post") each.state = "working"; }));
  fixture.view = answered;
  await act(async () => { chooseOffice({ range: "week" }); await new Promise((resolve) => setTimeout(resolve, 20)); });
  expect(fixture.calls.at(-1)).toBe("/api/work?range=week");
  expect(trigger().textContent).toBe("Game development2 bots · 3 open goals");
});

it("moves between the three pages and marks the one shown", async () => {
  await draw(createElement(OfficeViews, { view: "work" }));
  expect(host.querySelector('[aria-current="page"]')!.textContent).toBe("Work");
  await press(host.querySelector('[data-office-tab="project-map"]'));
  expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "showProjectMap" });
  await press(host.querySelector('[data-office-tab="team-map"]'));
  expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "showTeamMap" });
});

it("says when the work can't be read and reads again on request", async () => {
  fixture.fail = "offline";
  await draw(createElement(OfficeViews, { view: "work" }));
  expect(host.querySelector('[role="alert"]')!.textContent).toContain("offline");
  fixture.fail = null;
  await press(host.querySelector('[role="alert"] button'));
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it("answers a question once, by the request the server named", async () => {
  const goal = officeWorkFixture().goals[0]!, asking = goal.rows.find((each) => each.id === "sound")!;
  await draw(createElement(OfficeProvider, null, createElement(AnswerButtons, { row: asking, goal })));
  const buttons = [...host.querySelectorAll("button")];
  expect(buttons.map((each) => each.textContent)).toEqual(["Yes", "No"]);
  await press(buttons[0]);
  expect(fixture.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: "decideRequest", threadId: "t-sound", requestId: "ask-sound", behavior: "answer", message: "Yes" }));
  expect(buttons.every((each) => each.disabled)).toBe(true);
});

it("offers the answer again with the reason when it wasn't taken", async () => {
  const goal = officeWorkFixture().goals[2]!, asking = goal.rows.find((each) => each.id === "post")!;
  await draw(createElement(OfficeProvider, null, createElement(AnswerButtons, { row: asking, goal })));
  const allow = host.querySelector("button")!;
  expect(allow.textContent).toBe("Allow");
  await press(allow);
  await act(async () => { fixture.dispatch.mock.lastCall![0].onError("The bot has moved on."); });
  expect(host.querySelector('[role="alert"]')!.textContent).toBe("Your answer wasn't sent. The bot has moved on.");
  expect(allow.disabled).toBe(false);
});

it("sends a password to its own chat and never offers to type it here", async () => {
  await draw(createElement(OfficeProvider, null, createElement(AnswerButtons, { row: row("key", { state: "needs-you", ask: { kind: "open", threadId: "t-key", text: "API key", why: "password" } }) })));
  expect([...host.querySelectorAll("button")].map((each) => each.textContent)).toEqual(["Answer in chat"]);
  expect(host.querySelector("input, textarea")).toBeNull();
});

it("says how long a bot has been quiet", async () => {
  await draw(createElement(StatusMark, { row: { state: "working", lastActivityAt: NOW - 12 * 60_000 }, now: NOW }));
  expect(host.textContent).toBe("Quiet 12 min");
});
