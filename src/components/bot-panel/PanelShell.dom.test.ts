// @vitest-environment happy-dom
// The bot card in a real DOM, where effects run and focus moves: named links, Escape and focus, and the chat header's
// pill that opens it.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, BotSettingsSection } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), settingsOpen: false, bots: [] as Bot[], team: null as null | { admin: boolean; me: { email: string } }, config: null as null | { team: { name: string } } }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return {
    ...original,
    useStore: () => ({ state: { ...original.initialState, settingsOpen: fixture.settingsOpen, bots: fixture.bots, config: fixture.config ?? original.initialState.config }, dispatch: fixture.dispatch, flushBotPatches: () => Promise.resolve(null) }),
  };
});
vi.mock("@/state/team-people", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/team-people")>(),
  useTeamPeople: () => fixture.team,
}));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => false, readAdvancedMode: () => false, setAdvancedMode: vi.fn() }));
vi.mock("../DesktopCapabilities", async (importOriginal) => ({
  ...await importOriginal<typeof import("../DesktopCapabilities")>(),
  useCaptionChrome: () => ({ dragProps: {}, padClass: "" }),
}));
vi.mock("../Avatar", () => ({ BotAvatar: () => null, RavenAvatar: () => null }));
vi.mock("../AvatarImageGenerator", () => ({ AvatarImageGenerator: () => null }));
vi.mock("@/lib/use-organization-branding", () => ({ useOrganizationBranding: () => null }));
const stub = (name: string) => () => createElement("div", { [`data-stub-${name}`]: true });
vi.mock("./DetailsTab", async (importOriginal) => ({ ...await importOriginal<typeof import("./DetailsTab")>(), DetailsTab: stub("details") }));
vi.mock("./LibraryTab", () => ({ LibraryTab: stub("library") }));
vi.mock("./pages", () => ({
  PageBody: ({ page, popup }: { page: string; popup?: string | null }) =>
    createElement("div", { "data-stub-page": page, "data-popup": popup ?? undefined },
      createElement("section", { "data-panel-card": "approval" })),
  pageSurfaceCls: "",
}));

const { BotPanel } = await import("./PanelShell");
const { useChatMoreItems } = await import("../ChatMoreMenu");
const { openBotSettings } = await import("./panel-link");
const { ChatHeadPill } = await import("../ChatHeadPill");

const bot: Bot = {
  id: "scout", threadId: "thread-scout", name: "Scout", title: "Researcher", description: "", soul: "",
  notifications: true, color: "green", unread: false, messages: [],
  modelSelection: { instanceId: "claude", model: "claude-opus-5-5" },
};
const onClose = vi.fn();
const derived = { activeState: "idle", approvalMode: "ask", botRoutines: [], patch: vi.fn() } as never;

let host: HTMLDivElement;
let root: Root;
// The panel sits inside BotSettingsDialog's <aside role="dialog">, as it does in the app.
const render = (linkedSection: BotSettingsSection | null) =>
  flushSync(() => root.render(createElement("aside", { role: "dialog" }, createElement(BotPanel, { bot, derived, linkedSection, onClose }))));
// Passive effects and the renders they schedule.
const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const page = () => host.querySelector("[data-panel-page-view]")?.getAttribute("data-panel-page-view") ?? null;
const setting = () => host.querySelector("[data-setting-in-place]")?.getAttribute("data-setting-popup") ?? null;
// A drill-in page, a setting open in place on the card, or the card itself.
const at = () => page() ?? (setting() ? `card › ${setting()}` : host.querySelector("[data-panel-card-view]") ? "card" : null);
const click = (element: Element | null) => {
  if (!element) throw new Error("nothing to click");
  flushSync(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};
const press = (element: Element | null, key: string) => {
  if (!element) throw new Error("nothing to press");
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  flushSync(() => element.dispatchEvent(event));
  return event;
};
const menu = () => document.querySelector('[role="menu"]');
const shareButton = () => host.querySelector<HTMLButtonElement>('[data-panel-quick="share"] button');
const menuKeys = () => [...menu()!.querySelectorAll("[data-menu-key]")].map((row) => row.getAttribute("data-menu-key"));
const closeButton = () => host.querySelector<HTMLButtonElement>("[data-panel-close]");
const instructionsRow = () => host.querySelector<HTMLButtonElement>('[data-panel-edit="soul"]');
// What BotSettingsDialog's window listener would do with the key: close the whole panel.
const dialogCloses = vi.fn();
const onWindowKey = (event: KeyboardEvent) => {
  if (event.key === "Escape" && !event.defaultPrevented) dialogCloses();
};

beforeEach(() => {
  fixture.dispatch.mockReset();
  fixture.bots = [];
  fixture.team = null;
  fixture.config = null;
  onClose.mockReset();
  dialogCloses.mockReset();
  window.addEventListener("keydown", onWindowKey);
  // Menus close at once instead of animating out.
  document.documentElement.dataset.reducedMotion = "true";
  vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  window.removeEventListener("keydown", onWindowKey);
  flushSync(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  // A link without a page lands where its section does, so no test sees another's page.
  openBotSettings(vi.fn(), "overview");
});

describe("named links into the bot panel", () => {
  it("opens on the page a link names, and moves there when a link arrives while it is open", async () => {
    openBotSettings(fixture.dispatch, "access", { page: "apps" });
    render("access");
    await settle();
    expect(page()).toBe("apps");

    flushSync(() => openBotSettings(fixture.dispatch, "access", { page: "folder" }));
    await settle();
    expect(page()).toBe("folder");

    // MCP servers are listed on the apps page.
    flushSync(() => openBotSettings(fixture.dispatch, "access", { page: "mcp" }));
    await settle();
    expect(page()).toBe("apps");

    flushSync(() => openBotSettings(fixture.dispatch, "access"));
    await settle();
    expect(at()).toBe("card › where");
  });

  it("follows the same link again after the panel has moved on", async () => {
    openBotSettings(fixture.dispatch, "access");
    render("access");
    await settle();
    expect(at()).toBe("card › where");

    click(host.querySelector("[data-panel-back]"));
    expect(at()).toBe("card");

    flushSync(() => openBotSettings(fixture.dispatch, "access"));
    render("access");
    await settle();
    expect(at()).toBe("card › where");
  });

  it("opens the Instructions setting in place on the card for a soul link, and closes it when the panel moves on", async () => {
    openBotSettings(fixture.dispatch, "soul");
    render("soul");
    await settle();
    expect(at()).toBe("card › instructions");
    click(host.querySelector("[data-panel-back]"));
    expect(at()).toBe("card");
    click(instructionsRow());
    expect(at()).toBe("card › instructions");
    openBotSettings(fixture.dispatch, "overview");
    render("overview");
    await settle();
    expect(at()).toBe("card");
  });

  it("opens a permissions link on the Access setting in place, at Before it acts", async () => {
    openBotSettings(fixture.dispatch, "permissions");
    render("permissions");
    await settle();
    expect(at()).toBe("card › access");
    expect(host.querySelector("[data-setting-in-place] [data-popup-section]")?.getAttribute("data-popup-section")).toBe("approval");
  });

  it("lands usage, history and overview links on the card, with nothing open in place and no Advanced section", async () => {
    for (const section of ["usage", "history", "overview"] as const) {
      openBotSettings(fixture.dispatch, section);
      render(section);
      await settle();
      expect(at(), section).toBe("card");
      expect(host.querySelector("[data-bot-settings-section]"), section).toBeNull();
    }
  });

  it("opens voice, visibility and Slack links in place on the card, in the setting that holds them", async () => {
    for (const [section, popup] of [["voice", "voice"], ["visibility", "access"], ["slack", "connect"]] as const) {
      openBotSettings(fixture.dispatch, section);
      render(section);
      await settle();
      expect(at(), section).toBe(`card › ${popup}`);
    }
  });
});

describe("the card's Activity and Library", () => {
  it("are sections of the card, after Permissions and before Manage, each drawing what its tab drew", async () => {
    render(null);
    await settle();
    expect([...host.querySelectorAll("[data-panel-card-view] [data-panel-card]")].map((element) => element.getAttribute("data-panel-card")))
      .toEqual(["model", "computer", "approval", "activity", "library", "manage"]);
    for (const [id, label, stub] of [["activity", "Activity", "details"], ["library", "Library", "library"]] as const) {
      const section = host.querySelector(`section[data-panel-card="${id}"]`)!;
      expect(section.getAttribute("aria-label")).toBe(label);
      expect(section.textContent).toContain(label);
      expect(section.querySelector(`[data-stub-${stub}]`), id).not.toBeNull();
    }
  });
});

describe("the panel's top", () => {
  it("has only a round × at the row's end that closes the panel, with Bot settings' groups on the card itself and no gear or ⋯", async () => {
    render(null);
    await settle();
    const close = closeButton()!;
    expect(host.querySelector("button")).toBe(close);
    expect([...close.parentElement!.querySelectorAll("button")]).toEqual([close]);
    expect(close.getAttribute("aria-label")).toBe("Close settings");
    expect(close.getAttribute("title")).toBe("Close settings");
    expect(close.className).toContain("rounded-full");
    expect(close.className, "pushed to the row's end").toContain("ms-auto");
    expect(close.querySelector("svg")!.getAttribute("class")).toContain("lucide-x");
    expect(host.querySelector(".lucide-chevron-left"), "no back chevron on the card").toBeNull();
    expect(host.querySelector("[data-panel-gear], [data-panel-more]")).toBeNull();
    expect(host.querySelector("[data-panel-card-view] [data-panel-settings]")).not.toBeNull();
    click(close);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps what the old ⋯ held: Publish under the card's Share, and Find, Copy and Download in the chat's title menu", async () => {
    render(null);
    await settle();
    click(shareButton());
    await settle();
    expect(menuKeys().some((key) => key?.startsWith("publish:"))).toBe(true);
    expect(menuKeys(), "no bot sharing off a team").not.toContain("share-bot");
    press(shareButton(), "Escape");
    let keys: string[] = [];
    function TitleMenu() {
      keys = useChatMoreItems(bot).items.map((item) => item.key);
      return null;
    }
    flushSync(() => root.render(createElement(TitleMenu)));
    expect(keys).toEqual(expect.arrayContaining(["find", "copy", "download"]));
  });

  it("offers Share among the card's quick actions on a team, opening who has access from its menu, with × still alone on top", async () => {
    fixture.config = { team: { name: "Acme" } };
    render(null);
    await settle();
    expect([...host.querySelectorAll("[data-panel-quick]")].map((element) => element.getAttribute("data-panel-quick"))).toEqual(["message", "screen", "share"]);
    expect([...closeButton()!.parentElement!.querySelectorAll("button")]).toEqual([closeButton()]);
    click(shareButton());
    await settle();
    expect(menuKeys()).toContain("share-bot");
    press(shareButton(), "Escape");
  });

  it("opens a Bot settings row in place on the card, with Back to the bot, and Back brings the card back", async () => {
    render(null);
    await settle();
    click(instructionsRow());
    expect(at()).toBe("card › instructions");
    const header = [...host.querySelector("[data-setting-in-place] [data-panel-page-header]")!.children];
    expect(header.map((part) => part.hasAttribute("data-panel-back") ? "back" : part.tagName === "H3" ? part.textContent : part.outerHTML))
      .toEqual(["back", "Instructions"]);
    expect(host.querySelector("[data-panel-quick-actions]")).toBeNull();
    expect(host.querySelector("[data-panel-back]")!.getAttribute("aria-label")).toBe("Back to Scout");
    click(host.querySelector("[data-panel-back]"));
    expect(at()).toBe("card");
    expect(host.querySelector("[data-panel-quick-actions]")).not.toBeNull();
  });

  it("gives an inner page a header of Back to the bot, its title and its own action, and Back brings the card back", async () => {
    openBotSettings(fixture.dispatch, "overview", { page: "threads" });
    render("overview");
    await settle();
    const header = [...host.querySelector("[data-panel-page-header]")!.children];
    expect(header.map((part) => part.hasAttribute("data-panel-back") ? "back" : part.tagName === "H3" ? part.textContent : part.querySelector("[data-conversations-new]") ? "new thread" : part.outerHTML))
      .toEqual(["back", "Threads", "new thread"]);
    expect(host.querySelector("[data-panel-back]")!.getAttribute("aria-label")).toBe("Back to Scout");
    expect(host.querySelector("[data-panel-gear], [data-panel-more]")).toBeNull();
    click(host.querySelector("[data-panel-back]"));
    expect(at()).toBe("card");
  });

  it.each([
    ["ltr", { left: 950, right: 984 }, 984 - 288],
    ["rtl", { left: 40, right: 74 }, 40],
  ] as const)("opens the Share menu from its end edge into the panel in %s, under the button", async (dir, edges, left) => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(288);
    host.dir = dir;
    host.style.direction = dir;
    render(null);
    await settle();
    vi.spyOn(shareButton()!, "getBoundingClientRect").mockReturnValue({ ...edges, top: 13, bottom: 47, width: 34, height: 34, x: edges.left, y: 13, toJSON: () => ({}) });
    click(shareButton());
    await settle();
    const sheet = menu() as HTMLElement;
    expect(sheet.getAttribute("data-sidebar-popover-menu")).toBe("anchored");
    expect(sheet.style.left).toBe(`${left}px`);
    expect(sheet.style.top).toBe("53px");
    press(shareButton(), "Escape");
  });

  it.each([
    ["ltr", { left: 950, right: 984 }, 984 - 288],
    ["rtl", { left: 40, right: 74 }, 40],
  ] as const)("opens the Share menu above the button in %s when the card has scrolled it to the window's foot", async (dir, edges, left) => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(288);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(200);
    host.dir = dir;
    host.style.direction = dir;
    render(null);
    await settle();
    const top = window.innerHeight - 60;
    vi.spyOn(shareButton()!, "getBoundingClientRect").mockReturnValue({ ...edges, top, bottom: top + 34, width: 34, height: 34, x: edges.left, y: top, toJSON: () => ({}) });
    click(shareButton());
    await settle();
    expect((menu() as HTMLElement).style.left).toBe(`${left}px`);
    expect((menu() as HTMLElement).style.top).toBe(`${top - 6 - 200}px`);
    press(shareButton(), "Escape");
  });

  it("draws the Share quick action as its neighbours are drawn, and says when its menu is open", async () => {
    render(null);
    await settle();
    const trigger = shareButton()!;
    expect(trigger.className).toBe(host.querySelector('[data-panel-quick="message"]')!.className);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    press(trigger, "Escape");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("names the icon-only New thread and New routine in the page header", async () => {
    openBotSettings(fixture.dispatch, "overview", { page: "threads" });
    render("overview");
    await settle();
    const thread = host.querySelector("[data-panel-page-header] [data-conversations-new]")!;
    expect([thread.getAttribute("aria-label"), thread.getAttribute("title"), thread.textContent]).toEqual(["New thread", "New thread", ""]);
    flushSync(() => root.unmount());
    root = createRoot(host);
    openBotSettings(fixture.dispatch, "overview", { page: "routines" });
    render("overview");
    await settle();
    const routine = host.querySelector('[data-panel-page-header] [data-panel-action="new-routine"]')!;
    expect([routine.getAttribute("aria-label"), routine.getAttribute("title"), routine.textContent]).toEqual(["New routine", "New routine", ""]);
  });

  it("opens the Share menu from the keyboard on its first item, closes it on Tab, and gives focus back to Share", async () => {
    render(null);
    await settle();
    shareButton()!.focus();
    press(shareButton(), "ArrowDown");
    await settle();
    expect(menu()).not.toBeNull();
    expect(document.activeElement).toBe(menu()!.querySelector("[data-menu-key]"));
    press(document.activeElement, "Tab");
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(shareButton());
  });

  it("closes an open Share menu when the panel moves to another thread", async () => {
    render(null);
    await settle();
    click(shareButton());
    expect(menu()).not.toBeNull();
    flushSync(() => root.render(createElement("aside", { role: "dialog" }, createElement(BotPanel, { bot: { ...bot, threadId: "thread-other" }, derived, linkedSection: null, onClose }))));
    expect(menu()).toBeNull();
  });

  it("puts the name right under the avatar, with no call button beside it", async () => {
    render(null);
    await settle();
    const row = host.querySelector("[data-panel-name-row]")!;
    expect(row.querySelector("[data-panel-rename]")!.textContent).toBe("Scout");
    expect(host.querySelector("[data-panel-avatar]")!.nextElementSibling).toBe(row);
    expect(host.querySelector("[data-call-button]")).toBeNull();
  });
});

describe("the chat header's pill", () => {
  const withTasks: Bot = { ...bot, tasks: [
    { threadId: "thread-scout", title: "Plan the launch", createdAt: 1 },
    { threadId: "other", title: "Older notes", createdAt: 0, unread: true },
  ] };
  const pill = (props: Partial<Parameters<typeof ChatHeadPill>[0]> = {}) => {
    const header = document.createElement("div");
    document.body.append(header);
    const headerRoot = createRoot(header);
    const onToggle = vi.fn();
    flushSync(() => headerRoot.render(createElement(ChatHeadPill, { bot: withTasks, avatar: { state: "idle" }, privacy: null, onToggle, ...props })));
    return { header, onToggle, done: () => { flushSync(() => headerRoot.unmount()); header.remove(); } };
  };

  it("names the bot, opens the bot panel, and dots another conversation that needs a look", () => {
    const { header, onToggle, done } = pill();
    try {
      const button = header.querySelector<HTMLButtonElement>("[data-chathead-pill]")!;
      expect(button.textContent).toBe("Scout");
      expect(button.getAttribute("aria-label")).toBe("Open Scout's profile");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(button.hasAttribute("aria-controls")).toBe(false);
      expect(header.querySelector("[data-chathead-chevron]")).not.toBeNull();
      expect(header.querySelector("[data-chathead-elsewhere]")!.getAttribute("aria-label")).toBe("Other activity (1)");
      click(button);
      expect(onToggle).toHaveBeenCalledOnce();
    } finally {
      done();
    }
  });

  it("says the panel is open and points at it, then hides the hover chevron", () => {
    fixture.settingsOpen = true;
    const { header, done } = pill();
    try {
      const button = header.querySelector<HTMLButtonElement>("[data-chathead-pill]")!;
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(button.getAttribute("aria-controls")).toBe("bot-panel");
      expect(header.querySelector("[data-chathead-chevron]")).toBeNull();
    } finally {
      fixture.settingsOpen = false;
      done();
    }
  });

  it("names the conversation on screen when it is not the bot's main one", () => {
    const { header, done } = pill({ bot: { ...withTasks, mainThreadId: "other" } });
    try {
      const button = header.querySelector<HTMLButtonElement>("[data-chathead-pill]")!;
      expect(header.querySelector("[data-chathead-conversation]")!.textContent).toBe("Plan the launch");
      expect(button.getAttribute("aria-label")).toBe("Open Scout's profile, Plan the launch");
      expect(header.querySelector("[data-chathead-chevron]")).toBeNull();
    } finally {
      done();
    }
    const untitled = pill({ bot: { ...withTasks, mainThreadId: "other", tasks: [{ ...withTasks.tasks![0]!, title: "New thread" }, withTasks.tasks![1]!] } });
    try {
      expect(untitled.header.querySelector("[data-chathead-conversation]")!.textContent).toBe("Untitled chat");
    } finally {
      untitled.done();
    }
  });

  it("has no dot when the other conversations are quiet, and says who can read a team chat", () => {
    const quiet = pill({ bot: { ...withTasks, tasks: withTasks.tasks!.map((task) => ({ ...task, unread: false })) }, privacy: { kind: "private" } });
    try {
      expect(quiet.header.querySelector("[data-chathead-elsewhere]")).toBeNull();
      expect(quiet.header.querySelector('[data-chathead-privacy="private"]')!.textContent).toBe("Private · only you");
    } finally {
      quiet.done();
    }
  });
});

describe("Escape in the bot panel", () => {
  const onPage = async () => {
    openBotSettings(fixture.dispatch, "skills");
    render("skills");
    await settle();
    expect(page()).toBe("skills");
  };

  it("goes back from a drill-in page instead of closing the panel, though the panel sits in a dialog", async () => {
    await onPage();
    const back = host.querySelector<HTMLElement>("[data-panel-back]");
    back?.focus();
    const event = press(back, "Escape");
    expect(event.defaultPrevented).toBe(true);
    expect(at()).toBe("card");
    expect(dialogCloses).not.toHaveBeenCalled();
    // On the card, Escape is the dialog's: it closes the panel.
    press(instructionsRow(), "Escape");
    expect(dialogCloses).toHaveBeenCalledTimes(1);
  });

  it("closes the Share menu first, and goes back from a setting in place, before an Escape reaches the panel", async () => {
    render(null);
    await settle();
    shareButton()?.focus();
    click(shareButton());
    expect(menu()).not.toBeNull();
    press(shareButton(), "Escape");
    expect(menu()).toBeNull();
    expect(dialogCloses).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(shareButton());

    click(instructionsRow());
    await settle();
    expect(at()).toBe("card › instructions");
    press(document.activeElement, "Escape");
    expect(at()).toBe("card");
    expect(dialogCloses).not.toHaveBeenCalled();
    press(shareButton(), "Escape");
    expect(dialogCloses).toHaveBeenCalledTimes(1);
  });

  it("keeps focus in the panel after a setting opens in place and after Back, so Escape goes back, then closes", async () => {
    render(null);
    await settle();
    instructionsRow()!.focus();
    click(instructionsRow());
    await settle();
    expect(at()).toBe("card › instructions");
    expect(document.activeElement?.hasAttribute("data-panel-back")).toBe(true);
    press(document.activeElement, "Escape");
    await settle();
    expect(at()).toBe("card");
    expect(host.contains(document.activeElement)).toBe(true);
    expect(dialogCloses).not.toHaveBeenCalled();

    click(instructionsRow());
    await settle();
    click(document.activeElement);
    await settle();
    expect(at()).toBe("card");
    expect(host.contains(document.activeElement)).toBe(true);
    press(document.activeElement, "Escape");
    expect(dialogCloses).toHaveBeenCalledTimes(1);
  });
});

describe("focus around the hero", () => {
  const avatar = () => host.querySelector<HTMLElement>("[data-panel-avatar]");
  const card = () => host.querySelector("[data-panel-avatar-editor]");

  it("moves focus into the avatar editor, and back to the avatar however it closes", async () => {
    render(null);
    await settle();
    avatar()!.focus();
    click(avatar());
    await settle();
    expect(card()).not.toBeNull();
    expect(document.activeElement?.getAttribute("data-avatar-tab")).toBe("bot");

    const event = press(document.activeElement, "Escape");
    expect(event.defaultPrevented).toBe(true);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(avatar());
    expect(dialogCloses).not.toHaveBeenCalled();

    click(avatar());
    await settle();
    click(host.querySelector("[data-panel-scrim]"));
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(avatar());
    // Focus is back where Escape is heard: the next one is the dialog's.
    press(document.activeElement, "Escape");
    expect(dialogCloses).toHaveBeenCalledTimes(1);
  });

  it.each([["data-panel-rename", "Enter"], ["data-panel-rename", "Escape"], ["data-panel-label", "Enter"], ["data-panel-label", "Escape"]])(
    "gives focus back to the %s button after %s, so the next Escape still works",
    async (attr, key) => {
      render(null);
      await settle();
      click(host.querySelector(`[${attr}]`));
      const input = host.querySelector<HTMLInputElement>(`[${attr}-input]`);
      expect(document.activeElement).toBe(input);
      press(input, key);
      await settle();
      expect(host.querySelector(`[${attr}-input]`)).toBeNull();
      expect(document.activeElement).toBe(host.querySelector(`[${attr}]`));
      expect(dialogCloses).not.toHaveBeenCalled();
      press(document.activeElement, "Escape");
      expect(dialogCloses).toHaveBeenCalledTimes(1);
    },
  );
});

describe("one body for every bot", () => {
  const roundBot: Bot = { ...bot, mascotBody: "circle" };
  const everywhere = () => host.querySelector("[data-avatar-body-everywhere]");
  const openEditor = async (shown: Bot) => {
    flushSync(() => root.render(createElement("aside", { role: "dialog" }, createElement(BotPanel, { bot: shown, derived, linkedSection: null, onClose }))));
    await settle();
    click(host.querySelector("[data-panel-avatar]"));
    await settle();
  };

  it("gives this bot's body to every other bot that wears another one", async () => {
    fixture.bots = [roundBot, { ...bot, id: "ada", mascotBody: "cursor" }, { ...bot, id: "bob" }, { ...bot, id: "cara", mascotBody: "circle" }];
    await openEditor(roundBot);
    expect(everywhere()?.textContent).toBe("Give this body to the other bots (2)");
    click(everywhere());
    expect(fixture.dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: "updateBot", botId: "ada", patch: { mascotBody: "circle" } },
      { type: "updateBot", botId: "bob", patch: { mascotBody: "circle" } },
    ]);
  });

  it("on a Team Cloud, leaves out the bots this person may not restyle", async () => {
    fixture.team = { admin: false, me: { email: "me@example.test" } };
    fixture.bots = [
      roundBot,
      { ...bot, id: "edits", yourAccess: "edit" },
      { ...bot, id: "chats", yourAccess: "chat" },
      { ...bot, id: "my-freeraven", yourAccess: "chat", defaultBot: { person: "me@example.test" } },
      { ...bot, id: "their-freeraven", yourAccess: "chat", defaultBot: { person: "ada@example.test" } },
    ] as Bot[];
    await openEditor(roundBot);
    expect(everywhere()?.textContent).toBe("Give this body to the other bots (2)");
    click(everywhere());
    expect(fixture.dispatch.mock.calls.map(([action]) => action.botId)).toEqual(["edits", "my-freeraven"]);
  });

  it("is not offered once every bot wears this body, or while the bot shows a picture", async () => {
    fixture.bots = [roundBot, { ...bot, id: "cara", mascotBody: "circle" }];
    await openEditor(roundBot);
    expect(everywhere()).toBeNull();
    flushSync(() => root.unmount());
    root = createRoot(host);
    fixture.bots = [roundBot, { ...bot, id: "ada" }];
    await openEditor({ ...roundBot, avatarUrl: "/avatars/scout.png", avatarCrop: "circle" });
    expect(everywhere()).toBeNull();
  });
});
