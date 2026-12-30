// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { NOW, officeWorkFixture, row } from "@/lib/office/office-work-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ view: null as unknown, dispatch: vi.fn(), copy: vi.fn(async (_text: string) => "copied") }));
vi.mock("@/lib/copy-text", () => ({ copyText: fixture.copy }));
vi.mock("@/state/store", async (original) => ({
  ...await original<object>(),
  api: async (path: string) => path.startsWith("/api/work") ? structuredClone(fixture.view) : {},
}));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeProvider } = await import("../office/office-context");
const { chooseOffice, forgetOfficeChoice, officeChoice } = await import("@/lib/office/view-choice");
const { LIVE_POLL_MS } = await import("../office/use-live-read");
const { ProjectMapPage } = await import("./ProjectMapPage");
const { forgetOfficeFind, officeFind, setChips, setFindQuery, stepFind } = await import("@/lib/office/office-find-store");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, section: string) => ({
  id, threadId: `thread-${id}`, name: id, title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section,
}) as unknown as Bot;
const state = { ...initialState, bots: [bot("rex", "Game development"), bot("maya", "Marketing")], sections: ["Game development", "Marketing"] } as AppState;
let host: HTMLDivElement, root: Root;

beforeEach(async () => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1200, 800));
  fixture.view = officeWorkFixture();
  fixture.dispatch.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const draw = () => act(async () => {
  root.render(createElement(BotEditorStore, { value: { state, dispatch: fixture.dispatch } as never, children: createElement(OfficeProvider, { children: createElement(ProjectMapPage) }) }));
});
const poll = () => act(async () => { vi.advanceTimersByTime(LIVE_POLL_MS); });
const press = (element: Element | null) => act(async () => { (element as HTMLElement).click(); });
const choose = (patch: Parameters<typeof chooseOffice>[0]) => act(async () => { chooseOffice(patch); });
const canvas = () => host.querySelector<HTMLElement>("[data-project-map]")!;
const place = () => host.querySelector<HTMLElement>("[data-map-world]")!.style.transform;
const node = (id: string) => host.querySelector<HTMLElement>(`[data-map-node="${id}"]`);
const edges = () => [...host.querySelectorAll("[data-edge]")].map((edge) => `${edge.getAttribute("data-from")} ${edge.getAttribute("data-edge")} ${edge.getAttribute("data-to")}`);
const described = (element: Element) => document.getElementById(element.getAttribute("aria-describedby") ?? "")?.textContent;
const key = (target: Element, name: string) => act(async () => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
const pointer = (target: Element, type: string, x: number, y: number) => act(async () => {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
});

it("draws one flowchart per goal in its department's frame, with the picture's cards and lines", async () => {
  await draw();
  expect(host.querySelector("h1")!.textContent).toBe("Project map");
  expect([...host.querySelectorAll("[data-map-frame]")].map((frame) => [frame.querySelector("h2")!.textContent, frame.querySelectorAll("[data-map-goal]").length])).toEqual([["Game development2 goals", 2], ["Marketing1 goal", 1]]);
  expect(node("space:space")!.textContent).toBe("GoalBuild Space RunnerRex · 3 of 6 steps");
  expect(node("space:level2")!.textContent).toBe("BuilderWorkingBuild level 22 of 4 steps");
  expect(node("space:sound")!.textContent).toBe("AudioNeeds youMake the jump sound2 of 3 stepsHolding up 1 task");
  expect(node("space:finished:space")!.textContent).toBe("1 doneShow");
  expect(edges().filter((edge) => edge.startsWith("space:"))).toEqual([
    "space:space handed space:finished:space", "space:space handed space:level2", "space:space handed space:sound", "space:level2 needed space:test", "space:sound holding space:test",
  ]);
  expect(node("bugs:saves-1")).toBeNull();
  expect(host.querySelector("[data-map-hidden]")!.textContent).toBe("1 more in a chat you can't open");
  expect(host.querySelector("[data-map-legend]")!.textContent).toBe("WaitingWorkingQuietNeeds youFailedDoneHanded toNeeded byHolding things upBlocking");
});

it("says each card's relations in its description", async () => {
  await draw();
  expect(described(node("space:test")!)).toBe("Handed over by Rex. Needs first: Build level 2 and Make the jump sound.");
  expect(described(node("space:sound")!)).toBe("Handed over by Rex. Needed by: Test both levels. Holding up 1 task.");
  expect(described(node("space:space")!)).toContain("Handed to: Build level 1, Build level 2, Make the jump sound, and Test both levels.");
  expect(described(node("space:finished:space")!)).toBe("Build level 1");
});

it("opens a task's details, and the goal's own from its card, and marks the open one", async () => {
  await draw();
  await press(node("space:level2"));
  expect(officeChoice().taskId).toBe("level2");
  expect(node("space:level2")!.getAttribute("aria-current")).toBe("true");
  await press(node("bugs:bugs"));
  expect(officeChoice().taskId).toBe("bugs");
  expect(host.querySelectorAll("[data-map-node][aria-current]")).toHaveLength(1);
});

it("offers How far back, as Work does", async () => {
  await draw();
  expect(host.querySelector("[data-range-menu]")!.textContent).toBe("Today");
});

it("unfolds finished work from its card or the toggle, and lists files under tasks", async () => {
  await draw();
  await press(node("space:finished:space"));
  expect(officeChoice().showFinished).toBe(true);
  expect(document.activeElement).toBe(canvas());
  expect(node("space:level1")!.textContent).toContain("Done");
  expect(host.querySelector('[data-map-toggle="finished"]')!.getAttribute("aria-pressed")).toBe("true");
  expect(host.querySelector("[data-map-files]")).toBeNull();
  await press(host.querySelector('[data-map-toggle="files"]'));
  expect([...host.querySelectorAll("[data-map-files]")].map((list) => list.textContent)).toEqual(["one.json", "two.jsonenemies.ts"]);
});

it("keeps the view and the cards through refreshes, and fits again for another department, goal or toggle", async () => {
  await draw();
  const fitted = place();
  await key(canvas(), "ArrowLeft");
  await key(node("space:level2")!, "ArrowUp");
  await key(canvas(), "+");
  const moved = place(), card = node("space:level2");
  expect(moved).not.toBe(fitted);
  expect(host.querySelector("[data-map-fit]")!.textContent).not.toBe("");
  const next = officeWorkFixture();
  next.goals[0]!.rows.push(row("extra", { parentId: "space", task: "One more" }));
  fixture.view = next;
  await poll();
  expect(node("space:extra")).not.toBeNull();
  expect(node("space:level2")).toBe(card);
  expect(place()).toBe(moved);
  for (const patch of [{ department: "Marketing" }, { department: "Game development" }, { goalId: "bugs" }, { showFiles: true }]) {
    await key(canvas(), "ArrowLeft");
    const before = place();
    await choose(patch);
    expect(place(), JSON.stringify(patch)).not.toBe(before);
    const now = place();
    await press(host.querySelector("[data-map-fit]"));
    expect(place()).toBe(now);
  }
});

it("pans by dragging, even from a card, without opening it", async () => {
  await draw();
  const before = place(), card = node("space:level2")!;
  canvas().setPointerCapture = vi.fn();
  await pointer(card, "pointerdown", 100, 100);
  await pointer(card, "pointermove", 102, 101);
  expect(place()).toBe(before);
  await pointer(card, "pointermove", 160, 130);
  await act(async () => {
    card.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true, clientX: 160, clientY: 130 }));
    card.click();
  });
  expect(officeChoice().taskId).toBeNull();
  expect(place()).not.toBe(before);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  await press(card);
  expect(officeChoice().taskId).toBe("level2");
});

it("fits the room beside the details panel while nobody moved the map, and else only brings the open card into view", async () => {
  const room = (width: number) => vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, width, 800));
  const right = (id: string) => {
    const [x, , scale] = place().match(/-?[\d.]+/g)!.map(Number);
    return x! + (Number.parseFloat(node(id)!.parentElement!.style.left) + 196) * scale!;
  };
  await draw();
  const wide = place();
  room(700);
  await choose({ taskId: "level2" });
  expect(right("space:test")).toBeLessThanOrEqual(700);
  expect(place()).not.toBe(wide);
  room(1200);
  await choose({ taskId: null });
  expect(place()).toBe(wide);
  await key(canvas(), "ArrowDown");
  const moved = place();
  room(600);
  await choose({ taskId: "space" });
  expect(place()).toBe(moved);
  await choose({ taskId: "test" });
  expect(right("space:test")).toBe(580);
  expect(place().split("scale")[1]).toBe(moved.split("scale")[1]);
  const shown = place();
  room(1200);
  await choose({ taskId: null });
  expect(place()).toBe(shown);
});

it("scrolls to pan and zooms with the wheel and Ctrl", async () => {
  await draw();
  const before = place();
  const wheel = (init: WheelEventInit) => act(async () => { canvas().dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })); });
  await wheel({ deltaY: 40 });
  expect(place()).not.toBe(before);
  const zoom = () => host.querySelector("[data-map-fit]")!.textContent;
  const scale = zoom();
  const pinch = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 100 });
  Object.defineProperty(pinch, "ctrlKey", { value: true });
  await act(async () => { canvas().dispatchEvent(pinch); });
  expect(zoom()).not.toBe(scale);
});

it("shows one department in one frame, whole goals included, and says when there is nothing", async () => {
  await draw();
  await choose({ department: "Marketing" });
  expect([...host.querySelectorAll("[data-map-goal]")].map((goal) => goal.getAttribute("data-map-goal"))).toEqual(["spring"]);
  fixture.view = { now: NOW, goals: officeWorkFixture().goals.slice(0, 2) };
  await poll();
  expect(host.querySelector("[data-project-map-empty]")!.textContent).toBe("No goals here yet.");
  fixture.view = { now: NOW, goals: [] };
  await poll();
  expect(host.querySelector("[data-project-map-empty]")!.textContent).toContain("Work you ask your bots for shows here.");
  fixture.view = officeWorkFixture();
  await poll();
  expect(place()).toContain("scale(1)");
  await key(canvas(), "0");
});

it("dims what doesn't match and steps through the matches, on the map and its minimap", async () => {
  forgetOfficeFind();
  await draw();
  await act(async () => { setFindQuery("level"); });
  expect(officeFind().found).toBe(3);
  expect(node("space:finished:space")!.closest("[data-find]")!.getAttribute("data-find")).toBe("current");
  await act(async () => { stepFind(1); });
  expect(node("space:level2")!.closest("[data-find]")!.getAttribute("data-find")).toBe("current");
  expect(host.querySelector('[data-minimap-item="space:level2"]')!.getAttribute("data-find")).toBe("current");
  expect(node("space:sound")!.closest("[data-find]")!.getAttribute("data-find")).toBe("dim");
  expect(node("space:space")!.closest("[data-find]")).toBeNull();
  await act(async () => { stepFind(1); });
  expect(node("space:test")!.closest("[data-find]")!.getAttribute("data-find")).toBe("current");
  expect(node("space:level2")!.closest("[data-find]")).toBeNull();

  await act(async () => { setFindQuery("nothing like this"); });
  expect(host.querySelector("[data-office-no-match]")).not.toBeNull();
  await press(host.querySelector("[data-office-find-reset]"));
  expect(officeFind().query).toBe("");
  expect(host.querySelector("[data-find]")).toBeNull();

  await act(async () => { setChips(null, ["failed"]); });
  expect(node("spring:banner")!.closest("[data-find]")).toBeNull();
  expect(node("spring:post")!.closest("[data-find]")!.getAttribute("data-find")).toBe("dim");
  forgetOfficeFind();
});

it("counts a finished row folded into a done card as one match on that card, and brings it into view", async () => {
  forgetOfficeFind();
  await draw();
  await act(async () => { setFindQuery("Build level 1"); });
  expect(officeFind().found).toBe(1);
  expect(node("space:finished:space")!.closest("[data-find]")!.getAttribute("data-find")).toBe("current");
  expect(host.querySelector('[data-minimap-item="space:finished:space"]')!.getAttribute("data-find")).toBe("current");
  expect(node("space:level2")!.closest("[data-find]")!.getAttribute("data-find")).toBe("dim");
  forgetOfficeFind();
});

it("comes back to the view a person left in each department, and fits again once they ask", async () => {
  await draw();
  const fitted = place();
  await key(canvas(), "+");
  await key(canvas(), "ArrowLeft");
  const moved = place();
  await choose({ department: "Marketing" });
  const marketing = place();
  expect(marketing).not.toBe(moved);
  await choose({ department: null });
  expect(place()).toBe(moved);

  act(() => root.unmount());
  root = createRoot(host);
  await draw();
  expect(place()).toBe(moved);

  await press(host.querySelector("[data-map-fit]"));
  expect(place()).toBe(fitted);
  await choose({ department: "Marketing" });
  await choose({ department: null });
  expect(place()).toBe(fitted);
});

const around = (id: string) => node(id)!.parentElement!;

it("marks what is blocking each goal, down to the stuck card and how long it has been stuck", async () => {
  await draw();
  expect(host.querySelector("[data-map-blocked]")).toBeNull();
  expect(edges()).not.toContain("space:space blocking space:sound");
  const toggle = host.querySelector('[data-map-toggle="blocking"]')!;
  await press(toggle);
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(officeChoice().showBlocking).toBe(true);
  expect(around("space:space").querySelector("[data-map-blocked]")!.textContent).toBe("Blocked");
  expect(edges()).toContain("space:space blocking space:sound");
  expect(around("space:sound").querySelector("[data-map-stuck]")!.textContent).toBe("Stuck 25 min");
  expect(described(node("space:space")!)).toContain("Blocked");
  expect(host.querySelector("[data-map-stuck]")).toBe(around("space:sound").querySelector("[data-map-stuck]"));
});

it("puts a department's single tasks on an island of their own, and leaves them out for one goal", async () => {
  await draw();
  const island = host.querySelector('[data-map-singles="Marketing"]')!;
  expect(island.getAttribute("aria-label")).toBe("Single tasks");
  expect([...island.querySelectorAll("[data-map-node]")].map((card) => card.getAttribute("data-map-node"))).toEqual(["singles:Marketing:alone"]);
  await press(island.querySelector("[data-map-node]"));
  expect(officeChoice().taskId).toBe("alone");
  await choose({ goalId: "spring", taskId: null });
  expect(host.querySelector("[data-map-singles]")).toBeNull();
});

it("names the other departments of a shared goal", async () => {
  await draw();
  expect(around("spring:spring").querySelector("[data-map-also-in]")!.textContent).toBe("Also in Game development");
  expect(around("space:space").querySelector("[data-map-also-in]")).toBeNull();
});

it("counts the older goals and widens the range from there", async () => {
  await draw();
  const older = host.querySelector("[data-map-older]")!;
  expect(older.textContent).toBe("2 older goals aren't listedShow this week");
  await press(older.querySelector("[data-map-wider]"));
  expect(officeChoice().range).toBe("week");
  await choose({ range: "all" });
  expect(host.querySelector("[data-map-older] [data-map-wider]")).toBeNull();
});

it("offers a card's answers and its chat on hover and focus, without opening the card", async () => {
  await draw();
  const bar = around("space:sound").querySelector("[data-map-actions]")!;
  expect(bar.querySelector("[data-answer-buttons]")!.textContent).toContain("Yes");
  expect(bar.className).toContain("group-focus-within/node:opacity-100");
  await press(around("space:space").querySelector("[data-map-open-chat]"));
  expect(fixture.dispatch).toHaveBeenCalled();
  expect(officeChoice().taskId).toBeNull();
});

it("opens a file's task from its name when the file can't be shown in its folder", async () => {
  await draw();
  await choose({ showFiles: true });
  const file = around("space:level2").querySelector("[data-map-file]")!;
  expect(file.textContent).toBe("two.json");
  await press(file);
  expect(officeChoice().taskId).toBe("level2");
});

it("copies a link to what is shown at once and says so", async () => {
  fixture.copy.mockClear();
  await draw();
  await choose({ department: "Marketing", goalId: "spring" });
  await press(host.querySelector("[data-map-share]"));
  await act(async () => {});
  expect(fixture.copy).toHaveBeenCalledWith("freeraven://office/project-map?department=Marketing&goal=spring");
  expect(host.querySelector("[data-notice-toast]")!.textContent).toBe("Link copied");
  fixture.copy.mockResolvedValueOnce("failed");
  await press(host.querySelector("[data-map-share]"));
  await act(async () => {});
  expect(host.querySelector("[data-notice-toast]")!.textContent).toBe("Couldn't copy the link");
});
