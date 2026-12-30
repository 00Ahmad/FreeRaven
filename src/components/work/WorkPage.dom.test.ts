// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OfficeGoal, OfficeWorkView } from "../../../shared/office-work";
import { setLocale } from "@/lib/i18n";
import { goal, NOW, officeWorkFixture, plan, row } from "@/lib/office/office-work-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({
  view: null as unknown,
  fail: null as string | null,
  calls: [] as Array<{ path: string; init?: unknown }>,
  open: vi.fn(),
}));
async function fakeApi(path: string, init?: unknown) {
  fixture.calls.push({ path, init });
  if (fixture.view === "slow") return new Promise(() => {});
  if (fixture.fail) throw new Error(fixture.fail);
  return structuredClone(fixture.view);
}
vi.mock("@/state/store", async (original) => ({ ...await original<object>(), api: fakeApi }));
vi.mock("./use-open-work", () => ({ useOpenWork: () => fixture.open }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeProvider } = await import("../office/office-context");
const { chooseOffice, forgetOfficeChoice, officeChoice, OFFICE_VIEW_KEY } = await import("@/lib/office/view-choice");
const { WorkPage } = await import("./WorkPage");
const { LIVE_POLL_MS } = await import("../office/use-live-read");
const { PAGE_ROWS } = await import("./use-paged");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const GAME = "Game development", MARKETING = "Marketing";
const bot = (id: string, section: string, extra: Partial<Bot> = {}): Bot => ({
  id, threadId: `thread-${id}`, name: id[0]!.toUpperCase() + id.slice(1), title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section, ...extra,
} as unknown as Bot);
const state = {
  ...initialState, sections: [GAME, MARKETING],
  bots: [bot("rex", GAME, { chiefOfStaff: true } as Partial<Bot>), bot("builder", GAME), bot("audio", GAME), bot("maya", MARKETING), bot("designer", MARKETING)],
} as AppState;
const dispatch = vi.fn();
let host: HTMLDivElement, root: Root;

async function render(view: OfficeWorkView | "slow" | null, fail: string | null = null) {
  fixture.view = view;
  fixture.fail = fail;
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => {
    root.render(createElement(BotEditorStore, { value: { state, dispatch } as never, children: createElement(OfficeProvider, null, createElement(WorkPage)) }));
  });
}
const choose = (patch: Parameters<typeof chooseOffice>[0]) => act(async () => { chooseOffice(patch); });
const press = (element: Element | null | undefined) => act(async () => { (element as HTMLElement).click(); });
const find = (selector: string) => host.querySelector<HTMLElement>(selector);
const text = (selector: string, within: ParentNode = host) => [...within.querySelectorAll(selector)].map((node) => node.textContent);
const attrs = (selector: string, name: string, within: ParentNode = host) => [...within.querySelectorAll(selector)].map((node) => node.getAttribute(name));
const rowsOf = (id: string) => attrs("[data-work-row]", "data-work-row", find(`[data-work-goal="${id}"]`)!);
const view = (goals: OfficeGoal[], extra: Partial<OfficeWorkView> = {}): OfficeWorkView => ({ now: NOW, goals, ...extra });

const launch = (patch: Partial<OfficeGoal> = {}) => goal("root", "Plan the launch", [
  row("root", { botId: "rex", threadId: "t-lead", task: "Plan the launch" }),
  row("q", { botId: "audio", task: "Pick a date", state: "needs-you", question: "Tuesday or Friday?" }),
  row("d", { botId: "builder", task: "Write the post", state: "done", result: "Draft is ready.", finishedAt: NOW - 60_000 }),
], patch);

beforeEach(() => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  fixture.calls = [];
  fixture.open.mockReset();
  dispatch.mockReset();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

it("names the page Work and draws one named block per goal", async () => {
  await render(view([launch(), launch({ id: "root-2", title: "Tidy the inbox" })]));
  expect(find("h1")!.textContent).toBe("Work");
  expect(text("[data-work-goal] h2")).toEqual(["Plan the launch", "Tidy the inbox"]);
  const block = find("[data-work-goal]")!;
  expect(block.getAttribute("aria-labelledby")).toBe(block.querySelector("h2")!.id);
  expect(block.querySelector("h2 button")!.getAttribute("aria-label")).toBeNull();
  expect(block.querySelector("[data-goal-meta]")!.textContent).toBe("Lead: Rex · Started 1 hour ago · 1 of 2 tasks done");
  expect(block.querySelector("[role=img]")!.getAttribute("aria-label")).toBe("1 of 2 done");
});

it("lists what needs the person first, with the question, and the finished work's result on request", async () => {
  await render(view([launch()]));
  expect(rowsOf("root")).toEqual(["q", "root"]);
  const asked = find('[data-work-row="q"]')!;
  expect(asked.textContent).toContain("Tuesday or Friday?");
  await press(asked.querySelector("[data-answer-buttons] button"));
  expect(fixture.open).toHaveBeenLastCalledWith(expect.objectContaining({ botId: "audio", threadId: "t-q" }));
  const fold = find("[data-work-finished] button")!;
  expect([fold.textContent, fold.getAttribute("aria-expanded")]).toEqual(["1 done", "false"]);
  await press(fold);
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  const finished = find('[data-work-row="d"]')!;
  expect(host.querySelector(`#${CSS.escape(fold.getAttribute("aria-controls")!)}`)!.contains(finished)).toBe(true);
  expect(finished.textContent).toContain("Draft is ready.");
  expect(finished.querySelector("[data-open-chat]")!.textContent).toBe("Open chat, Write the post");
  await press(finished.querySelector("[data-open-chat]"));
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "builder", threadId: "t-d" });
});

it("opens the lead's conversation from Open <lead>", async () => {
  await render(view([launch()]));
  expect(find("[data-open-lead]")!.textContent).toBe("Open chat");
  expect(find("[data-open-lead]")!.getAttribute("aria-label")).toBe("Open chat with Rex");
  await press(find("[data-open-lead]"));
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "rex", threadId: "t-lead" });
});

it("keeps what a finished goal's lead said in the goal's heading", async () => {
  await render(view([goal("g", "Goal", [
    row("g", { state: "done", result: "Everything is live.", finishedAt: NOW - 60_000 }), row("task", { state: "done", finishedAt: NOW - 90_000 }),
  ], { state: "done", finishedAt: NOW - 60_000 })]));
  expect(text("[data-goal-result]")).toEqual(["Everything is live."]);
  expect(find("[data-goal-meta]")!.textContent).toBe("Lead: G · Ended 1 minute ago · 1 of 1 tasks done");
  expect(text("[data-work-finished] button")).toEqual(["1 done"]);
});

it("reads a goal and a task that ended well as complete, and one that was stopped as far as it got", async () => {
  const steps = plan(1, "Draft", "Check"), ended = { finishedAt: NOW - 1_000 };
  const made = (id: string, state: "done" | "stopped") => goal(id, id, [
    row(id, { state, ...ended }), row(`${id}-task`, { state, plan: steps, ...ended }),
  ], { state, plan: steps, ...ended });
  await render(view([made("good", "done"), made("cut", "stopped")]));
  const heads = ["good", "cut"].map((id) => find(`[data-work-goal="${id}"]`)!);
  expect(heads.map((head) => head.querySelector("[role=img]")!.textContent)).toEqual(["100%", "50%"]);
  expect(heads.map((head) => head.querySelector("[role=img]")!.getAttribute("aria-label"))).toEqual(["Done", "1 of 2 done"]);
  expect(heads.map((head) => head.querySelector("[data-goal-meta]")!.textContent)).toEqual([
    "Lead: Good · Ended just now · 1 of 1 tasks done", "Lead: Cut · Ended just now · 1 of 2 steps · 0 of 1 tasks done",
  ]);
  for (const head of heads) for (const button of head.querySelectorAll("[data-plan-toggle], [data-work-finished] button")) await press(button);
  expect(heads.map((head) => attrs("[data-step]", "data-step", head))).toEqual([["done", "done"], ["done", "doing"]]);
  expect(find('[data-work-row="good-task"]')!.textContent).toContain("2 of 2100%");
  expect(find('[data-work-row="cut-task"]')!.textContent).toContain("1 of 250%");
});

it("says how many rows are in chats the reader can't open, without describing them", async () => {
  await render(view([launch({ hidden: 2 }), launch({ id: "root-2", hidden: 1 })]));
  expect(text("[data-work-hidden]")).toEqual(["2 more in chats you can't open", "1 more in a chat you can't open"]);
  await choose({ layout: "board" });
  expect(text("[data-work-hidden]")).toEqual(["3 more in chats you can't open"]);
});

it("shows each row's step, progress, revisions, status and what it holds up", async () => {
  await render(officeWorkFixture());
  const level = find('[data-work-row="level2"]')!, sound = find('[data-work-row="sound"]')!, waiting = find('[data-work-row="test"]')!;
  expect(text("[data-work-line]", level)).toEqual(["Step 3 of 4 · Adding enemies"]);
  expect(level.textContent).toContain("2 of 450%");
  expect(level.textContent).toContain("Revisions 1");
  expect(attrs("[data-row-status]", "data-row-status", level)).toEqual(["working", "working"]);
  expect(text("[data-holding-up]", level)).toEqual([]);
  expect(text("[data-holding-up]", sound)).toEqual(["Holding up 1 task"]);
  expect(text("[data-answer-buttons] button", sound)).toEqual(["Yes", "No"]);
  expect(text("[data-work-line]", waiting)).toEqual(["Needs Build level 2 and Make the jump sound first"]);
  expect(waiting.textContent).toContain("Revisions None");
  expect(find('[data-work-goal="space"] [data-goal-meta]')!.textContent).toBe("Lead: Rex · Started 1 hour ago · 3 of 6 steps · 1 of 4 tasks done");
});

it("counts needs it may not describe, and says so when there are no others", async () => {
  await render(view([goal("g", "Goal", [
    row("g", { state: "waiting" }), row("a"), row("b"), row("c"),
    row("many", { state: "waiting", needs: ["a", "b", "c"], hiddenNeeds: 1 }), row("secret", { state: "waiting", hiddenNeeds: 1 }),
  ])]));
  expect(text('[data-work-row="many"] [data-work-line]')).toEqual(["Needs a, b, and +2 more first"]);
  expect(text('[data-work-row="secret"] [data-work-line]')).toEqual(["Needs a task in a chat you can't open"]);
});

it("folds an attempt that was sent again, out of the live rows and the failed count", async () => {
  await render(officeWorkFixture());
  expect(rowsOf("bugs")).toEqual(["saves-2"]);
  expect(attrs("[data-work-state]", "data-work-state", find('[data-work-goal="bugs"]')!)).toEqual(["quiet"]);
  const fold = find('[data-work-goal="bugs"] [data-work-finished] button')!;
  expect(fold.textContent).toBe("1 sent again");
  await press(fold);
  expect(rowsOf("bugs")).toEqual(["saves-2", "saves-1"]);
  expect(text('[data-work-row="saves-1"] [data-answer-buttons]')).toEqual([]);
});

it("offers another try through whoever handed the work out", async () => {
  await render(officeWorkFixture());
  const again = find('[data-work-row="banner"] [data-answer-buttons] button')!;
  expect(again.textContent).toBe("Try again");
  await press(again);
  expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: "send", botId: "maya", threadId: "t-spring" }));
});

it("shows one department's part of a shared goal, who leads it and how much is elsewhere", async () => {
  await render(officeWorkFixture());
  expect(attrs("[data-work-department]", "data-work-department")).toEqual([GAME, MARKETING]);
  expect(text("[data-work-elsewhere]")).toEqual([]);
  await choose({ department: GAME });
  expect(attrs("[data-work-department]", "data-work-department")).toEqual([]);
  expect(attrs("[data-work-goal]", "data-work-goal")).toEqual(["space", "bugs", "spring"]);
  const shared = find('[data-work-goal="spring"]')!;
  expect(text("[data-led-by]")).toEqual(["Led by Marketing"]);
  expect(rowsOf("spring")).toEqual([]);
  expect(text("[data-work-finished] button", shared)).toEqual(["1 stopped"]);
  expect(text("[data-work-elsewhere]", shared)).toEqual(["2 more tasks in other departments"]);
  await choose({ department: MARKETING });
  expect(rowsOf("spring")).toEqual(["post", "banner"]);
  expect(text("[data-work-elsewhere]")).toEqual(["1 more task in another department"]);
});

it("names General where no bot on the map belongs to it", async () => {
  await render(view([goal("g", "Goal", [row("g", { state: "waiting", department: "" }), row("art")])]));
  expect(text("[data-led-by]")).toEqual(["Led by General"]);
});

it("shows and hides the goal's plan, readable without its colours", async () => {
  await render(officeWorkFixture());
  const toggle = find('[data-work-goal="space"] [data-plan-toggle]')!;
  expect([toggle.textContent, toggle.getAttribute("aria-expanded"), find("[data-plan]")]).toEqual(["Show plan", "false", null]);
  expect(find('[data-work-goal="bugs"] [data-plan-toggle]')).toBeNull();
  await press(toggle);
  expect([toggle.textContent, toggle.getAttribute("aria-expanded")]).toEqual(["Hide plan", "true"]);
  expect(text("[data-step]").slice(2, 5)).toEqual(["Done: Build level 1", "Right now: Build level 2 and the sounds", "To do: Test it"]);
  expect(attrs('[aria-current="step"]', "data-step")).toEqual(["doing"]);
});

it("opens a row's details from its title, marks it and leaves its answer to the panel", async () => {
  await render(officeWorkFixture());
  const title = () => find('[data-open-details="sound"]')!;
  expect([title().tagName, title().getAttribute("aria-label")]).toEqual(["BUTTON", "Show details of Make the jump sound"]);
  await press(title());
  expect(officeChoice().taskId).toBe("sound");
  expect(find('[data-work-row="sound"]')!.hasAttribute("data-open")).toBe(true);
  expect(title().getAttribute("aria-current")).toBe("true");
  expect(text('[data-work-row="sound"] [data-answer-buttons]')).toEqual([]);
  await press(find('[data-open-details="space"]'));
  expect(officeChoice().taskId).toBe("space");
});

it("lists finished requests one bot did alone, and how many older goals are left out", async () => {
  await render(officeWorkFixture());
  expect(text("[data-work-singles] h2")).toEqual(["Single tasks"]);
  expect(attrs("[data-work-singles] [data-work-row]", "data-work-row")).toEqual(["alone"]);
  expect(find("[data-work-singles]")!.textContent).toContain("4,210 visitors.");
  expect(text("[data-work-older]")).toEqual(["2 older goals aren't listed"]);
  await choose({ department: GAME });
  expect(find("[data-work-singles]")).toBeNull();
  await choose({ department: null, goalId: "bugs" });
  expect(attrs("[data-work-goal]", "data-work-goal")).toEqual(["bugs"]);
  expect([find("[data-work-singles]"), find("[data-work-older]")]).toEqual([null, null]);
});

it("shows the same work as a board, with a count for every column", async () => {
  await render(officeWorkFixture());
  await press(find('[data-work-layout="board"]'));
  expect(find("[data-work-goal]")).toBeNull();
  const column = (id: string) => find(`[data-board-column="${id}"]`)!;
  const cards = (id: string) => attrs("[data-board-card]", "data-board-card", column(id));
  expect(["todo", "progress", "done", "qa", "approved"].map(cards)).toEqual([["test"], ["sound", "post", "banner", "saves-2", "level2"], ["art", "level1", "alone"], [], []]);
  expect(text("[data-board-column] h3 > span")).toEqual(["To do1", "In progress5", "Done3", "QA0", "Approved0"]);
  const sound = find('[data-board-card="sound"]')!, level = find('[data-board-card="level2"]')!;
  expect(sound.textContent).toContain("Is the shorter sound OK?");
  expect(text("[data-holding-up]", sound)).toEqual(["Holding up 1 task"]);
  expect(text("[data-card-goal]", sound)[0]).toContain("Build Space Runner");
  expect(text("[data-answer-buttons] button", sound)).toEqual(["Yes", "No"]);
  expect(level.textContent).toContain("Step 3 of 4 · Adding enemies");
  expect(level.textContent).toContain("2 of 4");
  expect(level.textContent).toContain("Revised 1×");
  await press(sound.querySelector("[data-open-details]"));
  expect(officeChoice().taskId).toBe("sound");
  expect(find('[data-board-card="sound"]')!.hasAttribute("data-open")).toBe(true);
});

it("heads a department's board with its Chief, and a goal's with the goal", async () => {
  await render(officeWorkFixture());
  await choose({ department: GAME, layout: "board" });
  expect(text("[data-board-head] h2, [data-board-head] p")).toEqual([GAME, "Chief: Rex · 3 goals · 0 of 5 approved"]);
  expect(find("[data-open-chief]")!.getAttribute("aria-label")).toBe("Open chat with Rex");
  await press(find("[data-open-chief]"));
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "rex", threadId: "thread-rex" });
  await choose({ department: MARKETING });
  expect(find("[data-open-chief]")).toBeNull();
  await choose({ goalId: "spring" });
  expect([find("[data-board-head]"), find("[data-open-details=spring]")!.textContent, find("[data-card-goal]")]).toEqual([null, "Spring campaign", null]);
  expect(text("[data-work-elsewhere]")).toEqual(["1 more task in another department"]);
});

it("gives every empty column its own words", async () => {
  await render(view([goal("g", "Goal", [row("g", { state: "waiting" }), row("task")])]));
  await choose({ layout: "board" });
  expect(text("[data-column-empty]")).toEqual(["Nothing is waiting to start", "Nothing finished yet", "No QA bot in this team. Approve finished work yourself.", "Nothing approved yet"]);
});

it("reads another range and keeps range and layout for the next visit", async () => {
  await render(officeWorkFixture());
  await press(find('[data-work-range="week"]'));
  expect(fixture.calls.at(-1)!.path).toBe("/api/work?range=week");
  expect(attrs("[data-work-goal]", "data-work-goal")).toHaveLength(3);
  await press(find('[data-work-layout="board"]'));
  expect(attrs('[aria-pressed="true"]', "aria-pressed")).toHaveLength(2);
  expect(JSON.parse(localStorage.getItem(OFFICE_VIEW_KEY)!)).toMatchObject({ range: "week", layout: "board" });
  forgetOfficeChoice();
  await render(officeWorkFixture());
  expect(find("[data-work-board]")).not.toBeNull();
});

it("tells an empty office from a department with nothing in it", async () => {
  await render(view([]));
  expect(find("[data-work-empty]")!.textContent).toBe("Work you ask your bots for shows here.");
  await press(find("[data-work-first]"));
  expect(fixture.open).toHaveBeenLastCalledWith({ botId: "rex", threadId: "thread-rex" });
  await render(view(officeWorkFixture().goals.slice(0, 1)));
  await choose({ department: MARKETING });
  expect([find("[data-work-empty]"), text("[data-work-none]")]).toEqual([null, ["No goals here yet."]]);
});

it("waits quietly for the first read, never calls an unread office empty, and says plainly when it can't be read until Try again works", async () => {
  await render("slow");
  expect([find("[data-work-loading]")!.textContent, find("[data-work-empty]")]).toEqual(["", null]);
  await act(async () => { vi.advanceTimersByTime(300); });
  expect(find("[data-work-loading]")!.textContent).toBe("Loading…");
  await render(null, "connect ECONNREFUSED");
  expect([find("[data-work-loading]"), find("[data-work-empty]")]).toEqual([null, null]);
  expect(find("[role=alert]")!.textContent).toBe("Can't reach FreeRaven right now. Live states are greyed out until it answers again.Try again");
  expect(find("[data-live-stale]")).not.toBeNull();
  fixture.fail = null;
  fixture.view = view([]);
  await press(find("[role=alert] button"));
  expect([find("[role=alert]"), find("[data-live-stale]"), find("[data-work-empty]") !== null]).toEqual([null, null, true]);
});

it("draws a long list a page at a time and never puts a button inside another", async () => {
  const rows = [row("g", { state: "waiting" }), ...Array.from({ length: 120 }, (_, index) => row(`task-${index}`, { plan: plan(1, "a", "b") }))];
  await render(view([goal("g", "Goal", rows)], { singles: [row("one", { state: "failed", finishedAt: NOW })] }));
  expect(rowsOf("g")).toHaveLength(PAGE_ROWS);
  const more = () => find("[data-work-goal] [data-show-more]");
  expect(more()!.textContent).toBe("+70 more");
  await press(more());
  await press(more());
  expect([rowsOf("g").length, more()]).toEqual([120, null]);
  expect(host.querySelector("button button, button a")).toBeNull();
  await choose({ layout: "board" });
  expect(text('[data-board-column="progress"] [data-column-count]')).toEqual(["121"]);
  expect(host.querySelector("button button, button a")).toBeNull();
});

it("polls every 3 seconds in the background and stops when closed", async () => {
  await render(view([]));
  expect(fixture.calls).toEqual([{ path: "/api/work", init: expect.not.objectContaining({ background: true }) }]);
  await act(async () => { vi.advanceTimersByTime(LIVE_POLL_MS); });
  expect(fixture.calls.at(-1)).toEqual({ path: "/api/work", init: expect.objectContaining({ background: true }) });
  act(() => root.unmount());
  const seen = fixture.calls.length;
  vi.advanceTimersByTime(LIVE_POLL_MS * 3);
  expect(fixture.calls).toHaveLength(seen);
  root = createRoot(host);
});
