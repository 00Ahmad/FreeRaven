// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { showToolsOverlay } from "@/lib/tools-overlay";
import { BotEditorStore, initialState, type AppState, type useStore } from "@/state/store";

const fixture = vi.hoisted(() => ({ panels: [] as { id: string; name: string; url?: string; page?: unknown }[] }));
vi.mock("@/lib/web-panel-preferences", () => ({ useWebPanels: () => fixture.panels }));

import { SidebarToolsRow } from "./SidebarToolsRow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;
const dispatch = vi.fn();
const NO_BURGERS = { features: { skillBurger: false } } as unknown as AppState["config"];

const sidebarKeys = vi.fn();
async function render(state: Partial<AppState> = {}) {
  const store = { state: { ...initialState, config: NO_BURGERS, ...state }, dispatch } as unknown as ReturnType<typeof useStore>;
  await act(async () => root.render(createElement("div", { onKeyDown: (event: { key: string }) => sidebarKeys(event.key) },
    createElement(BotEditorStore, { value: store, children: createElement(SidebarToolsRow) }))));
}
const row = () => host.querySelector<HTMLButtonElement>('[data-tour="tools"]')!;
const popup = () => document.querySelector<HTMLElement>("[data-tools-popup]");
const tiles = () => [...document.querySelectorAll<HTMLButtonElement>('[data-tools-popup] [role="menuitem"]')];
const tile = (id: string) => document.querySelector<HTMLButtonElement>(`[data-tools-popup] [data-sidebar-nav="${id}"]`)!;
const order = () => tiles().map((element) => element.dataset.sidebarNav);
const key = async (key: string, shiftKey = false) => {
  await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true })); });
};
const openTools = async () => { await act(async () => row().click()); };
const failedRun = {
  routines: [{ id: "daily", name: "Daily", botId: "scout", enabled: true }] as unknown as AppState["routines"],
  bots: [{ id: "scout" }] as unknown as AppState["bots"],
  routineRuns: [{ id: "r", routineId: "daily", status: "failed", scheduledFor: 1 }] as unknown as AppState["routineRuns"],
};

beforeEach(() => {
  setLocale("en");
  dispatch.mockReset();
  sidebarKeys.mockReset();
  fixture.panels = [];
  showToolsOverlay(null);
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; showToolsOverlay(null); vi.unstubAllGlobals(); });

describe("the Tools row", () => {
  it("is a labelled row with the tour's Tools anchor, and draws no tiles until it is opened", async () => {
    await render();
    expect(row().textContent).toBe("Tools");
    expect(row().getAttribute("aria-haspopup")).toBe("menu");
    expect(row().getAttribute("aria-expanded")).toBe("false");
    expect(popup()).toBeNull();
    expect(document.querySelector("[data-sidebar-nav]")).toBeNull();
  });

  it("carries Automations' dot for an unseen failed run, and drops it once seen", async () => {
    await render(failedRun);
    expect(row().querySelector('[data-testid="routines-attention"]')).not.toBeNull();
    await render({ ...failedRun, routineRuns: [{ id: "r", routineId: "daily", status: "failed", scheduledFor: 1, seenAt: 1 }] as unknown as AppState["routineRuns"] });
    expect(row().querySelector('[data-testid="routines-attention"]')).toBeNull();
  });
});

describe("the Tools popup", () => {
  it("opens as a menu card of tiles: Automations, Apps, then the Tools list's rows in order", async () => {
    await render();
    await openTools();
    expect(row().getAttribute("aria-expanded")).toBe("true");
    expect(popup()!.getAttribute("role")).toBe("menu");
    expect(popup()!.getAttribute("aria-label")).toBe("Tools");
    expect(row().getAttribute("aria-controls")).toBe(popup()!.id);
    expect(order()).toEqual(["automations", "apps", "skills", "library", "builder", "botLibrary", "vscode", "keychain", "team-map", "published-apps"]);
    expect(tiles().map((element) => element.textContent)).toEqual(["Automations", "Apps", "Skills", "Library", "Bot Builder", "Your Bot Library", "VS Code", "Keychain", "Team map", "Published apps"]);
  });

  it("shows Skill Burgers when the feature is on, Team files on a team, and a tile per web panel", async () => {
    fixture.panels = [{ id: "panel-1", name: "Fleet board", url: "http://127.0.0.1:7841/" }];
    await render({ config: { team: { name: "Crew" } } as unknown as AppState["config"] });
    await openTools();
    expect(order()).toEqual(["automations", "apps", "skills", "skill-burgers", "library", "builder", "botLibrary", "vscode", "keychain", "team-map", "published-apps", "team-files", "web-panel-panel-1"]);
    expect(tile("web-panel-panel-1").textContent).toBe("Fleet board");
  });

  it("draws each tile as a coloured rounded square with a white symbol and its name below", async () => {
    await render();
    await openTools();
    const square = tile("automations").firstElementChild!;
    expect(square.className).toContain("bg-(--tile-orange)");
    expect(square.className).toContain("text-(--tile-ink)");
    expect(square.querySelector("svg.lucide-zap")).not.toBeNull();
    expect(tile("apps").firstElementChild!.className).toContain("bg-(--tile-blue)");
    expect(tile("automations").lastElementChild!.className).toContain("truncate");
    const fills = tiles().map((element) => /bg-\(--tile-[a-z]+\)/.exec(element.firstElementChild!.className)?.[0]);
    expect(new Set(fills).size).toBe(fills.length);
  });

  it("keeps the guided tour's anchors on the Automations, Apps and Team map tiles", async () => {
    await render();
    await openTools();
    expect(tile("automations").dataset.tour).toBe("nav-automations");
    expect(tile("apps").dataset.tour).toBe("nav-apps");
    expect(tile("team-map").dataset.tour).toBe("team-tools");
  });

  it.each([
    ["automations", { type: "showRoutines", view: "list" }],
    ["apps", { type: "togglePlugins", open: true }],
    ["skills", { type: "showSkills" }],
    ["team-map", { type: "showTeamMap" }],
    ["published-apps", { type: "showPublishedApps" }],
  ])("opens %s as its row did, closes, and gives focus back to the Tools row", async (id, action) => {
    await render();
    await openTools();
    await act(async () => tile(id).click());
    expect(dispatch).toHaveBeenLastCalledWith(action);
    expect(popup()).toBeNull();
    expect(row().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(row());
  });

  it("opens Skill Burgers, Team files and a web panel through the store", async () => {
    fixture.panels = [{ id: "panel-1", name: "Fleet board", url: "http://127.0.0.1:7841/" }];
    await render({ config: { team: { name: "Crew" } } as unknown as AppState["config"] });
    for (const [id, action] of [["skill-burgers", { type: "showSkillBurgers" }], ["team-files", { type: "showTeamFiles" }], ["web-panel-panel-1", { type: "showWebPanel", id: "panel-1" }]] as const) {
      await openTools();
      await act(async () => tile(id).click());
      expect(dispatch).toHaveBeenLastCalledWith(action);
    }
  });

  it("toggles a tools panel open and shut as its row did, and opens Keychain in Settings", async () => {
    await render();
    await openTools();
    await act(async () => tile("library").click());
    await openTools();
    expect(tile("library").getAttribute("aria-current")).toBe("page");
    await act(async () => tile("library").click());
    await openTools();
    expect(tile("library").hasAttribute("aria-current")).toBe(false);
    await act(async () => tile("keychain").click());
    expect(dispatch).toHaveBeenLastCalledWith({ type: "toggleAppSettings", open: true, section: "vault" });
  });

  it("marks the open page's tile current: Automations, Apps while its panel is open, a web panel", async () => {
    fixture.panels = [{ id: "panel-1", name: "Fleet board", url: "http://127.0.0.1:7841/" }];
    await render({ activeView: "routines" });
    await openTools();
    expect(tile("automations").getAttribute("aria-current")).toBe("page");
    expect(tile("apps").hasAttribute("aria-current")).toBe(false);
    await render({ pluginsOpen: true });
    expect(tile("apps").getAttribute("aria-current")).toBe("page");
    await render({ activeView: "web-panel", webPanelId: "panel-1" });
    expect(tile("web-panel-panel-1").getAttribute("aria-current")).toBe("page");
  });

  it("carries Automations' dot on its tile", async () => {
    await render(failedRun);
    await openTools();
    expect(tile("automations").querySelector('[data-testid="routines-attention"]')).not.toBeNull();
    expect(tile("apps").querySelector('[data-testid="routines-attention"]')).toBeNull();
  });
});

describe("the Tools popup's keys", () => {
  it("takes focus on its first tile when it opens", async () => {
    await render();
    await openTools();
    expect(document.activeElement).toBe(tile("automations"));
  });

  it("opens from the row with the down arrow", async () => {
    await render();
    row().focus();
    await key("ArrowDown");
    expect(popup()).not.toBeNull();
    expect(document.activeElement).toBe(tile("automations"));
  });

  it("moves between tiles with the arrow keys, four to a row, and Home and End", async () => {
    await render();
    await openTools();
    await key("ArrowRight");
    expect(document.activeElement).toBe(tile("apps"));
    await key("ArrowDown");
    expect(document.activeElement).toBe(tile("botLibrary"));
    await key("ArrowLeft");
    expect(document.activeElement).toBe(tile("builder"));
    await key("ArrowUp");
    expect(document.activeElement).toBe(tile("automations"));
    await key("End");
    expect(document.activeElement).toBe(tile("published-apps"));
    await key("Home");
    expect(document.activeElement).toBe(tile("automations"));
  });

  it("keeps Tab and Shift+Tab inside the popup", async () => {
    await render();
    await openTools();
    await key("Tab", true);
    expect(document.activeElement).toBe(tile("published-apps"));
    await key("Tab");
    expect(document.activeElement).toBe(tile("automations"));
    expect(popup()).not.toBeNull();
  });

  it("opens the focused tile with Enter, as a keyboard click", async () => {
    await render();
    await openTools();
    await key("ArrowRight");
    await key("Enter");
    expect(popup()).not.toBeNull();
    await act(async () => { (document.activeElement as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })); });
    expect(dispatch).toHaveBeenLastCalledWith({ type: "togglePlugins", open: true });
    expect(document.activeElement).toBe(row());
  });

  it("closes on Escape and gives focus back to the Tools row, without the Escape reaching the sidebar", async () => {
    await render();
    await openTools();
    await key("ArrowRight");
    expect(sidebarKeys).toHaveBeenCalledWith("ArrowRight");
    await key("Escape");
    expect(popup()).toBeNull();
    expect(row().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(row());
    expect(sidebarKeys).not.toHaveBeenCalledWith("Escape");
  });
});

describe("dismissing the Tools popup", () => {
  it("closes on a press outside it, and stays open for a press inside it", async () => {
    await render();
    await openTools();
    await act(async () => { tile("apps").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    expect(popup()).not.toBeNull();
    const outside = document.createElement("button");
    document.body.append(outside);
    await act(async () => { outside.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    expect(popup()).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("stays open for a press on the guided tour's card", async () => {
    await render();
    await openTools();
    const card = document.createElement("div");
    card.setAttribute("data-tour-card", "");
    document.body.append(card);
    await act(async () => { card.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    expect(popup()).not.toBeNull();
  });

  it("closes when its row is clicked again", async () => {
    await render();
    await openTools();
    await openTools();
    expect(popup()).toBeNull();
    expect(row().getAttribute("aria-expanded")).toBe("false");
  });
});
