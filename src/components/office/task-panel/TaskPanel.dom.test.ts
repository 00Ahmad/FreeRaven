// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { OfficeWorkView } from "../../../../shared/office-work";
import { setLocale } from "@/lib/i18n";
import { NOW, officeWorkFixture, row } from "@/lib/office/office-work-fixture";
import type { Action, AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ view: null as unknown, posts: [] as string[], dispatch: vi.fn(), open: vi.fn() }));
vi.mock("@/state/store", async (original) => ({
  ...await original<object>(),
  api: async (path: string, init?: { method?: string }) => {
    if (init?.method === "POST") fixture.posts.push(path);
    return path.startsWith("/api/work") ? structuredClone(fixture.view) : {};
  },
}));
vi.mock("../../work/use-open-work", () => ({ useOpenWork: () => fixture.open }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeProvider } = await import("../office-context");
const { GoalMenu } = await import("../GoalMenu");
const { chooseOffice, forgetOfficeChoice, officeChoice } = await import("@/lib/office/view-choice");
const { WORK_POLL_MS } = await import("../../work/use-office-work");
const { openDrafts } = await import("@/lib/office/task-details-drafts");
const { TaskPanel } = await import("./TaskPanel");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, section: string) => ({
  id, threadId: `thread-${id}`, name: id, title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section,
}) as unknown as Bot;
const state = { ...initialState, bots: [bot("rex", "Game development"), bot("audio", "Game development"), bot("maya", "Marketing")], sections: ["Game development", "Marketing"] } as AppState;
let host: HTMLDivElement, root: Root;

beforeEach(async () => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  openDrafts("nothing");
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  fixture.view = officeWorkFixture();
  fixture.posts = [];
  fixture.dispatch.mockReset();
  fixture.open.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root.render(createElement(BotEditorStore, { value: { state, dispatch: fixture.dispatch } as never, children: createElement(OfficeProvider, {
      children: [createElement("button", { key: "opener", id: "opener" }, "open"), createElement(GoalMenu, { key: "goals" }), createElement(TaskPanel, { key: "panel" })],
    }) }));
  });
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.useRealTimers(); });

const panel = () => host.querySelector<HTMLElement>("[data-task-panel]");
const section = (name: string) => panel()!.querySelector(`[data-panel-section="${name}"]`);
const links = (name: string) => [...section(name)?.querySelectorAll("[data-row-link]") ?? []].map((link) => link.getAttribute("data-row-link"));
const open = (taskId: string | null) => act(async () => { chooseOffice({ taskId }); });
const press = (element: Element | null | undefined) => act(async () => { (element as HTMLElement).click(); });
const read = (change: (view: OfficeWorkView) => void) => {
  const view = officeWorkFixture();
  change(view);
  fixture.view = view;
  return act(async () => { vi.advanceTimersByTime(WORK_POLL_MS); });
};
const field = (name: string) => panel()!.querySelector<HTMLTextAreaElement>(`[data-draft-field="${name}"] textarea`);
const type = (name: string, text: string) => act(async () => {
  const area = field(name)!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, text);
  area.dispatchEvent(new Event("input", { bubbles: true }));
});
const key = (target: EventTarget, name: string) => act(async () => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
const last = () => fixture.dispatch.mock.lastCall![0] as Extract<Action, { type: "send" | "decideRequest" }> & { onError: (reason?: string) => void };

it("shows nothing until a row is picked, and nothing once it has gone", async () => {
  expect(panel()).toBeNull();
  await open("level2");
  expect(panel()!.tagName).toBe("ASIDE");
  expect(panel()!.getAttribute("aria-label")).toBe("Task details");
  await read((view) => { view.goals = view.goals.slice(1); });
  expect(panel()).toBeNull();
});

it("lists a working row's plan, step, scope, relations, revisions and files", async () => {
  await open("level2");
  const text = panel()!.textContent!;
  for (const part of ["Builder", "Working", "Build level 2", "Handed over by Rex", "Build Space Runner", "Step 3 of 4 · Adding enemies", "It can be finished in two minutes.", "Revised 1×", "enemies.ts"]) expect(text).toContain(part);
  expect([...section("plan")!.querySelectorAll("[data-plan-step]")].map((step) => step.getAttribute("data-plan-step"))).toEqual(["done", "done", "doing", "todo"]);
  expect(section("plan")!.textContent).toContain("2 of 4 steps");
  expect(links("needed-by")).toEqual(["test"]);
  await press(section("needed-by")!.querySelector("button"));
  expect(links("needs")).toEqual(["level2", "sound"]);
  expect(section("needs")!.textContent).toContain("Needs you");
});

it("counts needs in chats the reader can't open without naming them", async () => {
  await read((view) => { view.goals[0]!.rows.find((each) => each.id === "test")!.hiddenNeeds = 2; });
  await open("test");
  expect(panel()!.querySelector("[data-hidden-needs]")!.textContent).toBe("2 more in chats you can't open");
});

it("opens the bot's chat and settings, and picks the goal, in its own department when another is shown", async () => {
  await open("sound");
  await press(panel()!.querySelector("[data-open-chat]"));
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "audio", threadId: "t-sound" });
  await press(panel()!.querySelector("[data-open-settings]"));
  expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "toggleSettings", open: true, section: "overview", botId: "audio" });
  await act(async () => { chooseOffice({ department: "Marketing", taskId: "sound" }); });
  await press(panel()!.querySelector("[data-pick-goal]"));
  expect(officeChoice()).toMatchObject({ department: "Game development", goalId: "space", taskId: "sound" });
});

it("answers with a choice or typed words, and gives the words back with the reason when that fails", async () => {
  await open("sound");
  const box = panel()!.querySelector("[data-ask-box]")!;
  expect(box.textContent).toContain("Is the shorter sound OK?");
  expect(box.querySelector("[data-holding]")!.textContent).toBe("Holding up 1 task");
  expect([...box.querySelectorAll("[data-answer-buttons] button")].map((button) => button.textContent)).toEqual(["Yes", "No"]);
  await type("answer", "A bit longer");
  await key(field("answer")!, "Enter");
  expect(last()).toMatchObject({ type: "decideRequest", requestId: "ask-sound", behavior: "answer", message: "A bit longer" });
  expect(field("answer")!.value).toBe("");
  expect(box.querySelector("fieldset")!.disabled).toBe(true);
  await act(async () => last().onError("offline"));
  expect(field("answer")!.value).toBe("A bit longer");
  expect(box.querySelector("fieldset")!.disabled).toBe(false);
  expect(box.querySelector("[role=alert]")!.textContent).toBe("Your answer wasn't sent. offline");
});

it("offers allow and deny without a text field for an approval, and another try for a failure", async () => {
  await open("post");
  expect(field("answer")).toBeNull();
  expect([...panel()!.querySelectorAll("[data-answer-buttons] button")].map((button) => button.textContent)).toEqual(["Allow", "Don't allow"]);
  await open("banner");
  expect(panel()!.querySelector("[data-ask-box]")!.textContent).toBe("The image tool gave an error.Try again");
  expect(panel()!.querySelectorAll("[data-answer-buttons] button")).toHaveLength(1);
  await press(panel()!.querySelector("[data-answer-buttons] button"));
  expect(last()).toMatchObject({ type: "send", botId: "maya", threadId: "t-spring" });
});

it("keeps typed words through refreshes and closing, and clears them when another row opens", async () => {
  await open("level2");
  await type("message", "Make it har");
  const area = field("message");
  await read((view) => { view.goals[0]!.rows.push(row("more", { parentId: "space" })); view.now = NOW + 3_000; });
  expect(field("message")).toBe(area);
  expect(area!.value).toBe("Make it har");
  await open(null);
  await open("level2");
  expect(field("message")!.value).toBe("Make it har");
  await open("sound");
  expect(field("message")!.value).toBe("");
  await open("level2");
  expect(field("message")!.value).toBe("");
});

it("gives a message back to its row when sending fails, even after another row opened", async () => {
  await open("level2");
  await type("message", "Make it harder");
  await press(panel()!.querySelector('[data-draft-field="message"] button'));
  expect(last()).toMatchObject({ type: "send", botId: "builder", threadId: "t-level2", text: "Make it harder" });
  const { onError } = last();
  await open("sound");
  await act(async () => onError());
  expect(field("message")!.value).toBe("");
  await open("level2");
  expect(field("message")!.value).toBe("Make it harder");
  expect(panel()!.querySelector("footer [role=alert]")!.textContent).toContain("wasn't sent");
});

it("asks before it stops a task, and offers neither a message nor Stop in a room", async () => {
  await open("level2");
  await press(panel()!.querySelector("[data-stop-task]"));
  expect(fixture.posts).toEqual([]);
  const dialog = document.querySelector('[role="alertdialog"]')!;
  await key(window, "Escape");
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(panel()).not.toBeNull();
  expect(dialog.textContent).toContain("Builder stops working on this.");
  await press(panel()!.querySelector("[data-stop-task]"));
  await press([...document.querySelectorAll('[role="alertdialog"] button')].at(-1));
  expect(fixture.posts).toEqual(["/api/threads/t-space/job/level2/stop"]);
  await read((view) => { view.goals[0]!.rows.find((each) => each.id === "level2")!.groupId = "room"; });
  expect(panel()!.querySelector("footer")).toBeNull();
});

it("says how long a bot has been quiet and checks in with it, and shows the earlier try's result", async () => {
  await open("saves-2");
  expect(section("now")!.textContent).toContain("Quiet 12 min");
  await press(panel()!.querySelector("[data-check-in]"));
  expect(last()).toMatchObject({ type: "send", botId: "coder", threadId: "t-saves" });
  const checkIn = () => panel()!.querySelector<HTMLButtonElement>("[data-check-in]")!;
  expect(checkIn().disabled).toBe(true);
  expect(panel()!.querySelector<HTMLButtonElement>("[data-stop-task]")!.disabled).toBe(false);
  await act(async () => last().onError());
  expect(checkIn().disabled).toBe(false);
  expect(section("now")!.querySelector("[role=alert]")!.textContent).toContain("wasn't sent");
  expect(panel()!.querySelector('[data-attempt="saves-1"]')!.textContent).toContain("The build broke.");
});

it("shows a finished row's result, the lead's hand-offs and the bot's other work", async () => {
  await open("level1");
  expect(section("result")!.textContent).toContain("Level 1 plays from start to finish.");
  expect(section("now")).toBeNull();
  await open("space");
  expect(links("handed-to")).toEqual(["level1", "level2", "sound", "test"]);
  expect(links("also-has")).toEqual(["bugs"]);
  await open("alone");
  expect(panel()!.querySelector("[data-pick-goal]")).toBeNull();
});

it("folds a long scope", async () => {
  await read((view) => { view.goals[0]!.rows.find((each) => each.id === "level2")!.scope = "Long. ".repeat(100); });
  await open("level2");
  const button = section("scope")!.querySelector("button")!;
  expect(button.getAttribute("aria-expanded")).toBe("false");
  await press(button);
  expect(button.textContent).toBe("Show less");
});

it("takes the focus, and gives it back to what opened it on Escape or Close", async () => {
  const opener = document.getElementById("opener")!;
  for (const close of [() => key(document.activeElement!, "Escape"), () => press(panel()!.querySelector("[data-panel-close]"))]) {
    opener.focus();
    await open("level2");
    expect(document.activeElement).toBe(panel());
    await press(section("needed-by")!.querySelector("button"));
    expect(document.activeElement).toBe(panel());
    await close();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(opener);
  }
});

it("leaves Escape to a menu that is open above it", async () => {
  await open("level2");
  await press(host.querySelector("[data-goal-menu]")!.closest("button"));
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
  await key(document.querySelector('[role="menu"] button')!, "Escape");
  expect(panel()).not.toBeNull();
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
  await key(document.body, "Escape");
  expect(panel()).toBeNull();
});
