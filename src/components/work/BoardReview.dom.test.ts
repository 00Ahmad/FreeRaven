// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { officeReviewFixture } from "@/lib/office/office-review-fixture";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ posts: [] as unknown[], fail: null as string | null }));
vi.mock("@/state/store", async (original) => ({
  ...await original<object>(),
  api: async (_path: string, init?: { method?: string; body?: string }) => {
    if (init?.method !== "POST") return officeReviewFixture();
    fixture.posts.push(JSON.parse(init.body!));
    if (fixture.fail) throw new Error(fixture.fail);
    return { ok: true };
  },
}));
vi.mock("./use-open-work", () => ({ useOpenWork: () => vi.fn() }));

const { BotEditorStore, initialState } = await import("@/state/store");
const { OfficeProvider } = await import("../office/office-context");
const { chooseOffice, forgetOfficeChoice } = await import("@/lib/office/view-choice");
const { useReviewToast } = await import("../office/use-review");
const { UndoToast } = await import("../UndoToast");
const { TaskPanel } = await import("../office/task-panel/TaskPanel");
const { WorkPage } = await import("./WorkPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const GAME = "Game development", MARKETING = "Marketing";
const bot = (id: string, section: string, extra: Partial<Bot> = {}): Bot => ({
  id, threadId: `thread-${id}`, name: id[0]!.toUpperCase() + id.slice(1), title: "", description: "", notifications: false, color: "green", unread: false,
  modelSelection: { instanceId: "fixture", model: "model" }, tasks: [], messages: [], section, ...extra,
} as unknown as Bot);
const state = {
  ...initialState, sections: [GAME, MARKETING],
  bots: [bot("rex", GAME, { chiefOfStaff: true } as Partial<Bot>), bot("builder", GAME), bot("qa", GAME, { name: "QA & Verification", title: "QA & Verification" }), bot("maya", MARKETING), bot("designer", MARKETING)],
} as AppState;
let host: HTMLDivElement, root: Root;

function Toasts() {
  const [toast, show] = useReviewToast();
  return createElement(UndoToast, { toast, onDone: () => show(null) });
}

beforeEach(async () => {
  setLocale("en");
  localStorage.clear();
  forgetOfficeChoice();
  fixture.posts = [];
  fixture.fail = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { chooseOffice({ layout: "board" }); });
  await act(async () => {
    root.render(createElement(BotEditorStore, { value: { state, dispatch: vi.fn() } as never, children: createElement(OfficeProvider, {
      children: [createElement(WorkPage, { key: "work" }), createElement(TaskPanel, { key: "panel" }), createElement(Toasts, { key: "toasts" })],
    }) }));
  });
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

const find = (selector: string, within: ParentNode = host) => within.querySelector<HTMLElement>(selector);
const text = (selector: string, within: ParentNode = host) => [...within.querySelectorAll(selector)].map((node) => node.textContent);
const cards = (id: string) => [...find(`[data-board-column="${id}"]`)!.querySelectorAll("[data-board-card]")].map((card) => card.getAttribute("data-board-card"));
const card = (id: string) => find(`[data-board-card="${id}"]`)!;
const press = (element: Element | null | undefined) => act(async () => { (element as HTMLElement).click(); });
const choose = (patch: Parameters<typeof chooseOffice>[0]) => act(async () => { chooseOffice(patch); });
const panel = () => document.querySelector<HTMLElement>("[data-task-panel]")!;
const type = (area: HTMLTextAreaElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
  area.dispatchEvent(new Event("input", { bubbles: true }));
});

it("moves work through To do, In progress, Done, QA and Approved, and counts what is approved", () => {
  expect(["todo", "progress", "done", "qa", "approved"].map(cards)).toEqual([
    ["spring", "hero"], ["sound", "saves-2", "level2"], ["menu", "banner", "art"], ["level1"], ["post", "credits", "score", "music", "intro"],
  ]);
  expect(text("[data-board-head] p")).toEqual(["2 goals · 5 of 13 approved"]);
  expect(text("[data-review-chip]", card("saves-2"))).toEqual(["Sent back by QA · 1 fix"]);
  expect(text("[data-review-reason]", card("saves-2"))).toEqual(["“The save is lost when the game closes during a level.”"]);
  expect(text("[data-review-chip]", card("menu"))).toEqual(["Waiting for QA"]);
  expect(text("[data-review-chip]", card("level1"))).toEqual(["Checking · 3 of 5 checks"]);
  expect(text("[data-review-chip]", card("music"))).toEqual(["Approved by you"]);
  expect(text("[data-review-chip]", card("intro"))).toEqual(["Approved by QA & Verification"]);
  expect(card("art").hasAttribute("data-stopped")).toBe(true);
  expect([card("menu"), card("level1")].map((each) => find("[data-approve]", each))).toEqual([null, null]);
});

it("lets the person approve in a team with no QA bot, with Undo", async () => {
  await choose({ department: MARKETING });
  expect(text("[data-column-empty]")).toContain("No QA bot in this team. Approve finished work yourself.");
  expect(text("[data-board-head] p")).toEqual(["1 goal · 1 of 3 approved"]);
  const approve = find("[data-approve]", card("banner"))!;
  expect(approve.getAttribute("aria-label")).toBe("Approve Draw the banner");
  await press(approve);
  expect(fixture.posts).toEqual([{ rowId: "banner", action: "approve" }]);
  expect(find("[role=status]", document.body)!.textContent).toBe("Approved “Draw the banner”Undo");
  await press(find("[role=status] button", document.body));
  expect(fixture.posts.at(-1)).toEqual({ rowId: "banner", action: "undo" });
  expect(find("[role=status]", document.body)).toBeNull();
});

it("says plainly when an approval can't be saved", async () => {
  fixture.fail = "offline";
  await press(find("[data-approve]", card("banner")));
  expect(text("[role=alert]", card("banner"))).toEqual(["Couldn't save the review: offline"]);
  expect(find("[role=status]", document.body)).toBeNull();
});

it("folds Done and Approved to one line each on a narrow window", async () => {
  expect(text("[data-column-fold]").length).toBe(2);
  const fold = find('[data-board-column="approved"] [data-column-fold]')!;
  const body = find(`#${CSS.escape(fold.getAttribute("aria-controls")!)}`)!;
  expect([fold.getAttribute("aria-expanded"), body.classList.contains("max-md:hidden")]).toEqual(["false", true]);
  expect(fold.textContent).toBe("Approved5");
  await press(fold);
  expect([fold.getAttribute("aria-expanded"), body.classList.contains("max-md:hidden")]).toEqual(["true", false]);
});

it("shows a checked task's checks and history, and sends it back with a reason", async () => {
  await choose({ taskId: "level1" });
  const checks = find('[data-panel-section="checks"]', panel())!;
  expect(checks.textContent).toContain("3 of 5");
  expect([...checks.querySelectorAll("[data-check]")].map((each) => each.getAttribute("data-check"))).toEqual(["pass", "pass", "fail", "todo", "todo"]);
  expect(checks.querySelector("[data-check=fail]")!.textContent).toBe("Failed: It ends at the flag");
  expect(text("[data-history]", panel()).map((line) => line!.replace(/\d.*$/, ""))).toEqual(["Finished", "QA & Verification started checking"]);
  await press(find("[data-send-back-open]", panel()));
  const submit = find("[data-send-back-submit]", panel()) as HTMLButtonElement;
  const reason = find("[data-send-back] textarea", panel()) as unknown as HTMLTextAreaElement;
  expect([submit.disabled, document.activeElement === reason]).toEqual([true, true]);
  await act(async () => { reason.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(find("[data-send-back]", panel())).toBeNull();
  await press(find("[data-send-back-open]", panel()));
  await type(find("[data-send-back] textarea", panel()) as unknown as HTMLTextAreaElement, "  The flag is unreachable.  ");
  await press(find("[data-send-back-submit]", panel()));
  expect(fixture.posts).toEqual([{ rowId: "level1", action: "send-back", reason: "The flag is unreachable." }]);
  expect(find("[data-send-back]", panel())).toBeNull();
});

it("tells a fix's story and offers no verdict on unfinished or approved work", async () => {
  await choose({ taskId: "saves-2" });
  expect(text("[data-history]", panel()).map((line) => line!.replace(/\d{1,2}:\d{2}.*?(“|$)/, "$1"))).toEqual([
    "Finished", "Sent back by QA & Verification“The save is lost when the game closes during a level.”",
  ]);
  expect(find("[data-review-actions]", panel())).toBeNull();
  await choose({ taskId: "music" });
  expect(find("[data-review-actions]", panel())).toBeNull();
  await choose({ taskId: "banner" });
  expect(find("[data-review-actions]", panel())).not.toBeNull();
});
