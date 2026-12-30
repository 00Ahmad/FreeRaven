// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapComputer } from "../../shared/map-computer";
import type { OfficeWorkView } from "../../shared/office-work";
import { setLocale } from "@/lib/i18n";
import { officeWorkFixture } from "@/lib/office/office-work-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => {
  let value: { state: AppState; dispatch: (action: unknown) => void } | null = null;
  const listeners = new Set<() => void>();
  const dispatch = vi.fn();
  return {
    dispatch, computers: [] as MapComputer[], work: null as OfficeWorkView | null, workFails: false, teamMap: {} as object, teamMapFails: false,
    sites: {} as Record<string, string>, posts: [] as Array<{ path: string; body?: unknown }>,
    get value() { return value!; },
    set(state: AppState) { value = { state, dispatch }; for (const listener of listeners) listener(); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
});

async function fakeApi(path: string, init?: { method?: string; body?: string }) {
  if (init?.method) fixture.posts.push({ path, body: init.body && JSON.parse(init.body) });
  if (path.startsWith("/.well-known/freeraven/environment")) return { environmentId: "fixture" };
  if (path.startsWith("/api/work")) { if (fixture.workFails) throw new Error("no work"); return structuredClone(fixture.work); }
  if (path.startsWith("/api/team-map")) {
    if (fixture.teamMapFails) throw new Error("The map can't be read.");
    return { collaborations: [], queued: [], running: [], ...structuredClone(fixture.teamMap) };
  }
  if (path.startsWith("/api/computers/frames")) return { computers: structuredClone(fixture.computers), configured: true, available: true, now: Date.now() };
  if (path.startsWith("/api/team-computers")) return { computers: [], configured: true };
  if (path.startsWith("/api/sidebar-sections")) return { sections: ["Game development", "Marketing"], bots: [] };
  return {};
}
vi.mock("@/state/store", async (original) => {
  const actual = await original<typeof import("@/state/store")>();
  const { useSyncExternalStore } = await import("react");
  return { ...actual, api: fakeApi, useStore: () => useSyncExternalStore(fixture.subscribe, () => fixture.value) };
});
vi.mock("@/state/api", async (original) => ({ ...await original<object>(), api: fakeApi }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));
vi.mock("@/lib/map-browsing", async (original) => ({ ...await original<object>(), useMapBrowsing: () => fixture.sites }));
vi.mock("./DesktopCapabilities", () => ({
  useDesktopCapabilities: () => ({ capabilities: { dictation: { available: false } } }),
  useCaptionChrome: () => ({}),
}));

const { initialState } = await import("@/state/store");
const { TeamMapPage } = await import("./TeamMapPage");
const { OfficeProvider } = await import("./office/office-context");
const { useReviewToast } = await import("./office/use-review");
const { PAST_CHATS_KEY } = await import("./team-map/use-past-chats");
const { LIVE_POLL_MS } = await import("./office/use-live-read");
const { chooseOffice, forgetOfficeChoice, officeChoice } = await import("@/lib/office/view-choice");
const { forgetOfficeFind, setChips, setFindQuery } = await import("@/lib/office/office-find-store");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bot = (id: string, section: string, extra: Partial<Bot> = {}): Bot => ({
  id, threadId: `thread-${id}`, name: id, title: `${id} role`, description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section, ...extra,
} as Bot);
const GAME = "Game development";
const office = [
  bot("rex", GAME, { chiefOfStaff: true }), bot("coder", GAME), bot("builder", GAME), bot("audio", GAME), bot("tester", GAME),
  bot("maya", "Marketing", { chiefOfStaff: true }), bot("designer", "Marketing"), bot("planner", "Marketing"), bot("analyst", "Marketing"),
];
const LAYOUT = "fr-team-canvas:fixture", ORDER = `${LAYOUT}:bot-order`;
const SAVED = { [GAME]: { x: 40, y: 40 }, Marketing: { x: 1300, y: 60 } };

const resizes = new Set<() => void>();
class FixtureResizeObserver {
  constructor(private readonly callback: () => void) {}
  observe() { resizes.add(this.callback); }
  unobserve() {}
  disconnect() { resizes.delete(this.callback); }
}
const elementRect = HTMLElement.prototype.getBoundingClientRect;
let stored: Map<string, string>, width: number, host: HTMLDivElement, root: Root;
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  setLocale("en");
  vi.stubGlobal("ResizeObserver", FixtureResizeObserver);
  width = 1200;
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return this.matches("[data-team-canvas]") ? new DOMRect(0, 0, width, 800) : elementRect.call(this);
  };
  stored = new Map([[LAYOUT, JSON.stringify(SAVED)]]);
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
  Object.assign(fixture, { computers: [], work: officeWorkFixture(), workFails: false, teamMap: {}, teamMapFails: false, sites: {}, posts: [] });
  fixture.dispatch.mockReset();
  forgetOfficeChoice();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  HTMLElement.prototype.getBoundingClientRect = elementRect;
  resizes.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function ToastProbe() {
  const [toast] = useReviewToast();
  return toast && createElement("button", { type: "button", "data-probe-undo": "", onClick: toast.undo }, toast.text);
}
async function open(department: string | null | undefined, bots = office) {
  if (department !== undefined) chooseOffice({ department });
  fixture.set({ ...initialState, bots, sections: [GAME, "Marketing"] });
  await act(async () => { root.render(createElement(OfficeProvider, null, createElement(TeamMapPage), createElement(ToastProbe))); await wait(); });
}
const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => host.querySelector<HTMLElement>(selector)!;
const card = (id: string) => one(`[data-bot-id="${id}"]`).closest("article")!;
const cardIds = () => all("[data-bot-id]").map((each) => each.dataset.botId);
const press = (element: Element) => act(async () => { (element as HTMLElement).click(); await wait(5); });
const world = () => one("[data-canvas-world]").style.transform;
const view = () => { const [x, y, scale] = world().match(/-?[\d.]+(e-?\d+)?/g)!.map(Number); return { x, y, scale }; };

async function drag(from: Element, points: Array<{ x: number; y: number }>, over: Element | null) {
  const canvas = one("[data-team-canvas]");
  document.elementFromPoint = () => over;
  canvas.setPointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  const fire = (target: Element, type: string, { x, y }: { x: number; y: number }, buttons: number) => act(async () => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons, clientX: x, clientY: y }));
  });
  await fire(from, "pointerdown", points[0], 1);
  for (const point of points.slice(1)) await fire(canvas, "pointermove", point, 1);
  await fire(canvas, "pointerup", points.at(-1)!, 0);
  await act(async () => { await wait(5); });
}
/** The middle of a card, on screen. */
function middleOf(id: string) {
  const article = card(id), place = article.parentElement!, tile = article.closest("section")!, { x, y, scale } = view();
  const px = (value: string) => Number.parseFloat(value);
  return {
    x: x + (px(tile.style.left) + px(place.style.left) + px(article.style.width) / 2) * scale,
    y: y + (px(tile.style.top) + px(place.style.top) + px(article.style.height) / 2) * scale,
  };
}

describe("one department", () => {
  const teamMap = {
    collaborations: [{ groupId: "room", botIds: ["coder", "tester"], lastAt: 1 }, { groupId: "far", botIds: ["builder", "maya"], lastAt: 1 }],
    running: [{ sourceBotId: "maya", targetBotId: "planner", threadId: "t-post" }, { sourceBotId: "rex", targetBotId: "audio", threadId: "t-sound" }],
  };

  it("shows only its bots, around the Chief, with only its own hand-offs", async () => {
    fixture.teamMap = teamMap;
    stored.set(PAST_CHATS_KEY, "1");
    await open(GAME);
    expect(one("h1").textContent).toBe("Team map");
    expect(host.querySelector("main")).toBeNull();
    expect(all("section[data-team-key]").map((each) => each.dataset.teamKey)).toEqual([GAME]);
    expect(cardIds()).toEqual(["rex", "coder", "builder", "audio", "tester"]);
    expect(one("[data-department-count]").textContent).toBe("5 bots");
    expect(card("rex").style.width).toBe("300px");
    expect(all("[data-spoke]").map((each) => [each.dataset.spoke, each.dataset.tone])).toEqual([["coder", "attention"], ["builder", "working"], ["audio", "attention"], ["tester", "waiting"]]);
    expect(one('[data-spoke-label="audio"]').textContent).toBe("Make the jump sound");
    expect(all("[data-handoff-line]").map((each) => each.dataset.state)).toEqual(["connected"]);
    expect(one("[data-handoff-list] summary").textContent).toBe("Who hands work to whom · 2");
    expect(all("[data-handoff-list] button")).toHaveLength(2);
  });

  it("is one Tab stop per department, and the arrow keys move between its bots in the order they are drawn", async () => {
    await open(null);
    const heads = (key: string) => all(`[data-team-key="${key}"] [data-bot-id]`);
    const stops = () => all("[data-bot-id]").filter((each) => each.tabIndex === 0).map((each) => each.dataset.botId);
    const keyOn = async (target: HTMLElement, key: string) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      await act(async () => { target.dispatchEvent(event); });
      return event;
    };
    const game = heads(GAME);
    expect(stops()).toEqual([game[0].dataset.botId, heads("Marketing")[0].dataset.botId]);
    game[0].focus();
    await keyOn(game[0], "ArrowDown");
    expect(document.activeElement).toBe(game[1]);
    expect(stops()).toEqual([game[1].dataset.botId, heads("Marketing")[0].dataset.botId]);
    await keyOn(game[1], "End");
    expect(document.activeElement).toBe(game.at(-1));
    expect((await keyOn(game.at(-1)!, "ArrowRight")).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(game.at(-1));
    await keyOn(game.at(-1)!, "Home");
    expect(document.activeElement).toBe(game[0]);
    expect(host.textContent).toContain("Tab moves between departments, the arrow keys between bots");
  });

  it("offers How far back, as Work does", async () => {
    fixture.teamMap = teamMap;
    await open(GAME);
    expect(one("[data-range-menu]").textContent).toBe("Today");
  });

  it("draws past chats only once they are asked for", async () => {
    fixture.teamMap = teamMap;
    await open(GAME);
    expect(all("[data-handoff-line]")).toHaveLength(0);
    expect(one("[data-past-chats]").getAttribute("aria-pressed")).toBe("false");
    await press(one("[data-past-chats]"));
    expect(all("[data-handoff-line]").map((each) => each.dataset.state)).toEqual(["connected"]);
    expect(stored.get(PAST_CHATS_KEY)).toBe("1");
  });

  it("is opened by its name among all of them, and every hand-off counts there", async () => {
    fixture.teamMap = teamMap;
    stored.set(PAST_CHATS_KEY, "1");
    await open(null);
    expect(all("section[data-team-key]")).toHaveLength(2);
    expect(card("rex").style.width).toBe("512px");
    expect(all("[data-spoke]").map((each) => each.dataset.spoke)).toEqual(["coder", "builder", "audio", "tester", "designer", "planner", "analyst"]);
    expect(all("[data-spoke-label]")).toHaveLength(0);
    expect(one('[data-spoke="audio"]').dataset.tone).toBe("attention");
    expect(all("[data-handoff-line]")).toHaveLength(2);
    expect(one("[data-handoff-list] summary").textContent).toBe("Who hands work to whom · 4");
    await press(one('[data-show-department="Marketing"]'));
    expect(officeChoice().department).toBe("Marketing");
    expect(cardIds()).toEqual(["maya", "designer", "planner", "analyst"]);
    expect(document.activeElement).toBe(one("[data-team-canvas]"));
    expect(stored.get(LAYOUT)).toBe(JSON.stringify(SAVED));
  });

  it("keeps today's layout with the screens beside the bots", async () => {
    fixture.computers = [{ id: "coder", kind: "bot", name: "coder", botIds: ["coder"], state: "idle" }];
    await open(GAME, office.map((each) => each.id === "coder" ? { ...each, computer: "cloud" } as Bot : each));
    await act(async () => { await wait(); });
    expect(all("[data-computer-node]")).toHaveLength(1);
    expect(one("[data-spoke]")).toBeNull();
    expect(card("rex").style.width).toBe("236px");
    expect(cardIds()).toHaveLength(5);
    await press(one("[data-show-screens]"));
    expect(one("[data-show-screens]").getAttribute("aria-pressed")).toBe("false");
    expect(all("[data-computer-node]")).toHaveLength(0);
    expect(all("[data-spoke]")).toHaveLength(4);
  });
});

describe("a card with work", () => {
  it("shows the task, its line, goal, progress, what it holds up and the buttons that settle it", async () => {
    await open(GAME);
    const audio = card("audio");
    expect(audio.dataset.card).toBe("task");
    expect(audio.querySelector("[data-row-status]")!.textContent).toBe("Needs you");
    expect(audio.querySelector("[data-card-task]")!.getAttribute("aria-label")).toBe("Show details of Make the jump sound");
    expect(audio.querySelector("[data-card-line]")!.textContent).toBe("Is the shorter sound OK?");
    expect(audio.querySelector("[data-card-goal]")!.textContent).toBe("Goal Build Space Runner");
    expect(audio.querySelector("[data-card-progress]")!.textContent).toBe("2 of 3");
    expect(audio.querySelector("[data-card-holding]")!.textContent).toBe("Holding up 1 task");
    expect([...audio.querySelectorAll("[data-card-answers] button")].map((each) => each.textContent)).toEqual(["Yes", "No"]);
    expect(card("tester").querySelector("[data-card-line]")!.textContent).toMatch(/^Needs .*Build level 2.*Make the jump sound.* first$/);
    expect(card("builder").querySelector("[data-card-line]")!.textContent).toBe("Step 3 of 4 · Adding enemies");
    expect(card("builder").querySelector("[data-card-revised]")!.textContent).toBe("Revised 1×");
    expect(card("coder").querySelector("[data-row-status]")!.textContent).toBe("Quiet 12 min");
    expect(card("builder").querySelector('[aria-label="Open chat with builder"]')).not.toBeNull();
    expect(card("builder").querySelector('[aria-label="Desktop for builder"]')).not.toBeNull();
    expect(card("builder").querySelector('[aria-label="Change default model for builder"]')!.textContent).toContain("model");
  });

  it("answers in place, and opens the details from the task but the settings from the bot", async () => {
    await open(GAME);
    await press(card("audio").querySelector("[data-card-answers] button")!);
    expect(fixture.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: "decideRequest", requestId: "ask-sound", message: "Yes" }));
    expect(officeChoice().taskId).toBeNull();
    const before = Number.parseFloat(card("audio").style.height);
    await press(card("audio").querySelector("[data-card-task]")!);
    expect(officeChoice().taskId).toBe("sound");
    expect(card("audio").querySelector("[data-card-answers]")).toBeNull();
    expect(card("audio").dataset.cardOpen).toBe("true");
    expect(Number.parseFloat(card("audio").style.height)).toBe(before - 32);
    await press(one('[data-bot-id="audio"]'));
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "toggleSettings", open: true, section: "identity", botId: "audio" });
  });

  it("lists the Chief's goals, each opening its own details", async () => {
    await open(GAME);
    const rex = card("rex");
    expect(rex.querySelector("[data-card-goals]")!.textContent).toBe("2 goals");
    const lines = [...rex.querySelectorAll<HTMLElement>("[data-card-goal-line]")];
    expect(lines.map((line) => line.dataset.cardGoalLine)).toEqual(["space", "bugs"]);
    expect(lines[0].textContent).toBe("Build Space RunnerBuild level 2 and the sounds1 needs you3 of 6");
    await press(lines[1]);
    expect(officeChoice().taskId).toBe("bugs");
  });

  it("keeps the site a working bot browses and a lost signal in sight", async () => {
    fixture.sites = { coder: "example.com", rex: "example.org" };
    await open(GAME, office.map((each) => ({ ...each, ...(each.id === "builder" ? { activity: "no-signal" } : { busy: true }) }) as Bot));
    expect(card("coder").querySelector("[data-browsing-status]")!.textContent).toBe("Browsing example.com");
    expect(card("rex").querySelector("[data-browsing-status]")!.textContent).toBe("Browsing example.org");
    expect(card("builder").querySelector("[data-card-status]")!.textContent).toBe("No signal");
  });

  it("stays the plain card, map task included, where the office lists no work", async () => {
    fixture.work = { ...officeWorkFixture(), goals: [] };
    fixture.teamMap = { tasks: [{ botId: "coder", threadId: "t", task: "Fix the lost saves", plan: { done: 1, total: 4 } }] };
    await open(GAME);
    expect(all("article").every((each) => each.dataset.card === "plain" && each.style.height === "126px")).toBe(true);
    expect(card("coder").querySelector("[data-bot-task]")!.textContent).toContain("Fix the lost saves");
  });
});

describe("arranging", () => {
  it("moves a department by its header, and keeps every department's place", async () => {
    await open(null);
    const { scale } = view();
    await drag(one('[data-show-department="Marketing"]'), [{ x: 500, y: 100 }, { x: 520, y: 100 }, { x: 560, y: 120 }], null);
    const saved = JSON.parse(stored.get(LAYOUT)!);
    expect(saved[GAME]).toEqual(SAVED[GAME]);
    expect(saved.Marketing.x).toBeCloseTo(1300 + 60 / scale);
    expect(saved.Marketing.y).toBeCloseTo(60 + 20 / scale);
    expect(officeChoice().department).toBeNull();
    await act(async () => { one('[aria-label="Arrange Marketing department"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); });
    expect(JSON.parse(stored.get(LAYOUT)!).Marketing.y).toBeCloseTo(70 + 20 / scale);
  });

  it("reorders bots around the Chief by dragging and from the keyboard, without touching the saved places", async () => {
    await open(GAME);
    const target = middleOf("builder");
    await drag(one('[data-bot-id="coder"]'), [middleOf("coder"), { x: target.x, y: target.y - 30 }, { x: target.x, y: target.y - 20 }], one("section[data-team-key]"));
    expect(JSON.parse(stored.get(ORDER)!)[GAME]).toEqual(["builder", "coder", "audio", "tester", "rex"]);
    expect(cardIds()).toEqual(["rex", "builder", "coder", "audio", "tester"]);
    await act(async () => { one('[data-bot-id="coder"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true, bubbles: true })); });
    expect(cardIds()).toEqual(["rex", "builder", "audio", "coder", "tester"]);
    expect(stored.get(LAYOUT)).toBe(JSON.stringify(SAVED));
  });

  it("moves a bot to another department at once and moves it back on Undo", async () => {
    await open(null);
    await drag(card("coder").querySelector("[data-card-task]")!, [middleOf("coder"), { x: 700, y: 300 }, { x: 710, y: 300 }], one('section[data-team-key="Marketing"]'));
    expect(officeChoice().taskId).toBeNull();
    expect(fixture.posts).toEqual([{ path: "/api/sidebar-sections", body: { name: "Marketing", botIds: ["coder"] } }]);
    expect(one("[data-probe-undo]").textContent).toBe("Moved coder to Marketing.");
    await press(one("[data-probe-undo]"));
    expect(fixture.posts.at(-1)).toEqual({ path: "/api/sidebar-sections", body: { name: GAME, botIds: ["coder"] } });
  });

  it("hides a deleted department at once, keeps it on Undo, and deletes it once the Undo is gone", async () => {
    await open(null);
    const remove = () => fixture.posts.filter((each) => each.path.startsWith("/api/sidebar-sections?section="));
    const deleteMarketing = async () => {
      await press(one('[data-department-info-open="Marketing"]'));
      await press(one("[data-team-delete]"));
    };
    await deleteMarketing();
    expect(all("section[data-team-key]").map((each) => each.dataset.teamKey)).toEqual([GAME, ""]);
    expect(remove()).toEqual([]);
    expect(one("[data-probe-undo]").textContent).toBe("Deleted Marketing. Its bots moved to General.");
    await press(one("[data-probe-undo]"));
    expect(all("section[data-team-key]").map((each) => each.dataset.teamKey)).toEqual([GAME, "Marketing"]);
    await deleteMarketing();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); await wait(5); });
    expect(remove()).toEqual([{ path: "/api/sidebar-sections?section=Marketing", body: undefined }]);
  });
});

describe("an empty office", () => {
  it("says the map fills up as bots are made, and offers to make one", async () => {
    fixture.set({ ...initialState, bots: [], sections: [] });
    await act(async () => { root.render(createElement(OfficeProvider, null, createElement(TeamMapPage))); await wait(); });
    expect(one("[data-team-map-empty]").textContent).toContain("No bots yet.");
    expect(host.querySelector("[data-team-canvas]")).toBeNull();
    await press(one("[data-team-map-create]"));
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "newBot" });
  });
});

describe("the view", () => {
  it("fits for another department, and stays put when a refresh changes the cards", async () => {
    await open(GAME);
    const fitted = world();
    const next = officeWorkFixture();
    next.goals[0].rows.find((each) => each.id === "sound")!.state = "working";
    fixture.work = next;
    const height = card("audio").style.height;
    await act(async () => { await wait(LIVE_POLL_MS + 100); });
    expect(card("audio").style.height).not.toBe(height);
    expect(world()).toBe(fitted);
    await act(async () => { chooseOffice({ department: "Marketing" }); });
    expect(world()).not.toBe(fitted);
  });

  it("brings the bot found into sight, marks it and dims the rest, also on the minimap", async () => {
    forgetOfficeFind();
    await open(GAME);
    for (let step = 0; step < 4; step += 1) await press(one('[aria-label="Zoom in"]'));
    const zoomed = world();
    await act(async () => { setFindQuery("audio"); });
    expect(world()).not.toBe(zoomed);
    expect(card("audio").closest("[data-find]")!.getAttribute("data-find")).toBe("current");
    expect(card("coder").closest("[data-find]")!.getAttribute("data-find")).toBe("dim");
    expect(one('[data-minimap-item="audio"]').getAttribute("data-find")).toBe("current");
    const { x, y } = middleOf("audio");
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1200);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(800);
    await act(async () => { setFindQuery(""); setChips(GAME, ["needs-you"]); });
    expect(card("audio").closest("[data-find]")).toBeNull();
    expect(card("coder").closest("[data-find]")!.getAttribute("data-find")).toBe("dim");
    forgetOfficeFind();
  });

  it("comes back to the view the person left in a department, until they fit it again", async () => {
    await open(GAME);
    const fitted = world();
    await press(one('[aria-label="Zoom in"]'));
    const zoomed = world();
    await act(async () => { chooseOffice({ department: "Marketing" }); });
    expect(world()).not.toBe(zoomed);
    await act(async () => { chooseOffice({ department: GAME }); });
    expect(world()).toBe(zoomed);
    await press(one("[data-map-fit]"));
    expect(world()).toBe(fitted);
    await act(async () => { chooseOffice({ department: "Marketing" }); });
    await act(async () => { chooseOffice({ department: GAME }); });
    expect(world()).toBe(fitted);
  });

  it("fits beside a panel, unless the person moved the map: then the open card stays in sight", async () => {
    await open(GAME);
    const resize = (to: number) => act(async () => { width = to; for (const callback of resizes) callback(); });
    const wide = view();
    await resize(760);
    expect(view().scale).toBeLessThan(wide.scale);
    await resize(1200);
    expect(view()).toEqual(wide);
    await press(one('[aria-label="Zoom in"]'));
    const zoomed = view().scale;
    await act(async () => { chooseOffice({ taskId: "sound" }); });
    await resize(760);
    expect(view().scale).toBe(zoomed);
    expect(middleOf("audio").x).toBeCloseTo(380);
    expect(middleOf("audio").y).toBeCloseTo(400);
  });
});

it("packs departments nobody placed for the room there is, and leaves them alone under a view the person moved", async () => {
  stored.delete(LAYOUT);
  await open(null);
  const spots = () => all("section[data-team-key]").map((each) => [each.style.left, each.style.top]);
  const resize = (to: number) => act(async () => { width = to; for (const callback of resizes) callback(); });
  const beside = spots();
  expect(new Set(beside.map(([, top]) => top)).size).toBe(1);
  expect(view().scale).toBeGreaterThan(0.6);
  const whole = () => all("section[data-team-key]").every((each) => {
    const { x, y, scale } = view(), top = Number.parseFloat(each.style.top), left = Number.parseFloat(each.style.left);
    return x + left * scale >= 0 && x + (left + Number.parseFloat(each.style.width)) * scale <= width && y + top * scale >= 0 && y + (top + Number.parseFloat(each.style.height)) * scale <= 800;
  });
  await resize(300);
  expect(spots()).not.toEqual(beside);
  expect(whole()).toBe(true);
  await resize(1200);
  expect(spots()).toEqual(beside);
  await press(one('[aria-label="Zoom in"]'));
  const zoomed = view().scale;
  await resize(300);
  expect(spots()).toEqual(beside);
  expect(view().scale).toBe(zoomed);
  await press(one('[aria-label="Fit departments to view"]'));
  expect(spots()).not.toEqual(beside);
  expect(whole()).toBe(true);
});

it("marks the bots a message names, and the ones it went to", async () => {
  await open(GAME);
  const field = one("textarea") as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "@coder hello");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(card("coder").className).toContain("ring-accent/25");
  expect(card("builder").className).not.toContain("ring-accent/25");
  await press(one('[aria-label="Send to tagged bots"]'));
  expect(fixture.dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "send", botId: "coder" }));
  expect(all("[data-sent-highlight]").map((each) => each.closest("article"))).toEqual([card("coder")]);
});

it("takes a desktop dropped on a department", async () => {
  await open(null);
  const drop = new Event("drop", { bubbles: true, cancelable: true });
  Object.assign(drop, { dataTransfer: { types: ["application/x-fr-computer"], getData: () => "computer_1" } });
  await act(async () => { one('section[data-team-key="Marketing"]').dispatchEvent(drop); await wait(5); });
  expect(one('aside[aria-label="Desktops"]')).not.toBeNull();
});

it("says once, in plain words, when the map can't be read, and still opens when the work can't", async () => {
  Object.assign(fixture, { teamMapFails: true, workFails: true });
  await open(GAME);
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  expect(one('[role="alert"]').textContent).toBe("Can't reach FreeRaven right now. Live states are greyed out until it answers again.Try again");
  expect(one("[data-live-stale]")).not.toBeNull();
  expect(one("[data-canvas-world]").style.visibility).toBe("");
  expect(cardIds()).toHaveLength(5);
});

it("keeps every tool in the header, named even when only its icon shows", async () => {
  await open(null);
  const names = ["[data-coordination-open]", "[data-show-screens]", "[data-team-map-desktops]"].map((selector) => [one(selector).textContent, Boolean(one(selector).title)]);
  expect(names).toEqual([["Coordination", true], ["Show screens", true], ["Desktops", true]]);
  expect(one("summary[aria-label='Add to team map']")).not.toBeNull();
  await press(one("[data-team-map-desktops]"));
  expect(one('aside[aria-label="Desktops"]')).not.toBeNull();
  await press(one('[data-department-info-open="Marketing"]'));
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
});

it("offers someone on a remote window nothing that manages the office", async () => {
  vi.stubGlobal("ogb", { remoteClient: { active: true } });
  await open(null);
  for (const selector of ["[data-coordination-open]", "[data-show-screens]", "[data-team-map-desktops]", "summary[aria-label='Add to team map']", "[data-department-info-open]"]) expect(one(selector)).toBeNull();
  expect(cardIds()).toHaveLength(9);
});
