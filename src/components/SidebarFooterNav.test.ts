import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SidebarDensity, SidebarToolsLayout } from "@/lib/sidebar-preferences";

const fixture = vi.hoisted(() => ({
  advanced: false,
  dispatch: vi.fn(),
  state: {} as Record<string, unknown>,
  toolsLayout: "rows" as SidebarToolsLayout,
  panels: [] as { id: string; name: string; url: string }[],
}));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced, setAdvancedMode: () => {} }));
vi.mock("@/state/store", () => ({ useStore: () => ({ state: fixture.state, dispatch: fixture.dispatch }) }));
vi.mock("@/lib/sidebar-preferences", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/sidebar-preferences")>(),
  useSidebarToolsLayout: () => fixture.toolsLayout,
}));
vi.mock("@/lib/web-panel-preferences", () => ({ useWebPanels: () => fixture.panels }));
vi.mock("./UpdateIndicator", () => ({ UpdateIndicator: () => null }));
import { SidebarBottomButtons, SidebarFooterNav } from "./SidebarFooterNav";

type Props = { children?: ReactNode; [key: string]: unknown };
function nodes(value: ReactNode): ReactElement<Props>[] {
  return Children.toArray(value).flatMap((child) => {
    if (!isValidElement(child)) return [];
    const node = child as ReactElement<Props>;
    return [node, ...nodes(node.props.children)];
  });
}
function render(density: SidebarDensity, { toolsLayout = "rows", rail = false }: { toolsLayout?: SidebarToolsLayout; rail?: boolean } = {}) {
  fixture.toolsLayout = toolsLayout;
  let tree!: ReturnType<typeof SidebarFooterNav>;
  function Capture() { tree = SidebarFooterNav({ density, rail }); return tree; }
  const html = renderToStaticMarkup(createElement(Capture));
  return { html, nodes: nodes(tree) };
}

beforeEach(() => {
  fixture.advanced = false;
  fixture.dispatch.mockReset();
  fixture.state = { activeView: "chat", routines: [{ id: "daily", name: "Daily", botId: "scout", enabled: true }], webhooks: [], bots: [{ id: "scout" }], routineRuns: [], pluginsOpen: false };
  fixture.toolsLayout = "rows";
  fixture.panels = [];
  vi.stubGlobal("window", {});
});
afterEach(() => vi.unstubAllGlobals());

describe("sidebar footer places", () => {
  it.each([false, true])("draws no Tools list in the footer at list density (advanced: %s): Advanced mode's tools are in the Tools popup above Inbox", (advanced) => {
    fixture.advanced = advanced;
    for (const toolsLayout of ["rows", "toolbar"] as const) {
      const { html } = render("comfortable", { toolsLayout });
      expect(html).toBe("");
      for (const id of ["automations", "apps", "files", "skills", "team-map", "routines", "triggers"]) expect(html).not.toContain(`data-sidebar-nav="${id}"`);
      expect(html).not.toContain(">Tools<");
      expect(html).not.toContain('data-tour="tools"');
    }
  });

  it.each([false, true])("puts Automations on the avatars-only density ahead of Apps, with Team map (advanced: %s)", (advanced) => {
    fixture.advanced = advanced;
    const html = render("icons").html;
    expect(html).toContain('aria-label="Automations" title="Automations"');
    expect(html).toContain('aria-label="Team map" title="Team map"');
    expect(html.indexOf('data-sidebar-nav="automations"')).toBeLessThan(html.indexOf('data-sidebar-nav="apps"'));
  });

  it("keeps the avatars-only column's order: Automations, Skills, Skill Burgers, Apps, the tools panels, Team map, Published apps", () => {
    fixture.advanced = true;
    expect([...render("icons").html.matchAll(/data-sidebar-nav="([^"]+)"/g)].map((match) => match[1])).toEqual([
      "automations", "skills", "skill-burgers", "apps", "library", "builder", "botLibrary", "vscode", "keychain", "team-map", "published-apps",
    ]);
  });

  it("keeps only Apps on Simple mode's rail: Automations and Team map are in its account menu", () => {
    const html = renderToStaticMarkup(createElement(() => SidebarFooterNav({ density: "icons", rail: true })));
    expect(html).toContain('aria-label="Apps" title="Apps"');
    expect(html).toContain('data-tour="tools"');
    expect(html).not.toContain('data-sidebar-nav="automations"');
    expect(html).not.toContain('data-sidebar-nav="team-map"');
  });

  it("opens the Automations page through the store from the avatars-only column, and marks it current while open", () => {
    fixture.advanced = true;
    const { nodes: tree } = render("icons");
    (tree.find((node) => node.props.id === "automations" && typeof node.props.onClick === "function")!.props.onClick as () => void)();
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "showRoutines", view: "list" });
    fixture.state.activeView = "routines";
    expect(render("icons").html).toMatch(/data-sidebar-nav="automations"[^>]*aria-current="page"/);
  });

  it("adds a button per pinned web panel after Team map in the avatars-only column, in Advanced mode only", () => {
    fixture.panels = [{ id: "panel-1", name: "Fleet board", url: "http://127.0.0.1:7841/" }];
    fixture.state = { ...fixture.state, activeView: "web-panel", webPanelId: "panel-1" };
    expect(render("icons").html).not.toContain('data-sidebar-nav="web-panel-panel-1"');
    fixture.advanced = true;
    const { html, nodes: tree } = render("icons");
    expect(html.indexOf('data-sidebar-nav="web-panel-panel-1"')).toBeGreaterThan(html.indexOf('data-sidebar-nav="team-map"'));
    expect(html).toContain('aria-label="Fleet board" title="Fleet board"');
    expect(html).toMatch(/data-sidebar-nav="web-panel-panel-1"[^>]*aria-current="page"/);
    const row = tree.find((node) => node.props.id === "web-panel-panel-1" && typeof node.props.onClick === "function")!;
    (row.props.onClick as () => void)();
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "showWebPanel", id: "panel-1" });
  });

  it("draws an avatars-only button as a 46px square with radius 12 and the ink hover, holding a 20px icon", () => {
    fixture.advanced = true;
    fixture.panels = [{ id: "panel-1", name: "Fleet board", url: "http://127.0.0.1:7841/" }];
    const html = render("icons").html;
    const row = /<button type="button" data-sidebar-nav="web-panel-panel-1"[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/button>/.exec(html)!;
    expect(row[1]!.split(" ")).toEqual(expect.arrayContaining(["rounded-xl", "size-[46px]", "hover:bg-ink/[0.06]"]));
    expect(row[2]).toMatch(/<svg[^>]*width="20" height="20"[^>]*class="lucide lucide-globe/);
    expect(row[2]).not.toContain(">Fleet board</span>");
  });

  it("keeps the guided tour's anchors on the avatars-only column", () => {
    fixture.advanced = true;
    const html = render("icons").html;
    expect(html).toContain('data-tour="tools"');
    expect(html).toMatch(/data-tour="nav-automations" data-sidebar-nav="automations"/);
    expect(html).toMatch(/data-tour="nav-apps" data-sidebar-nav="apps"/);
    expect(html).toMatch(/data-tour="team-tools" data-sidebar-nav="team-map"/);
  });

  it("carries the dot for an unseen failed run on Automations, and clears it once seen", () => {
    fixture.advanced = true;
    fixture.state.routineRuns = [{ id: "r", routineId: "daily", status: "failed", scheduledFor: 1 }];
    const html = render("icons").html;
    expect(html.indexOf('data-testid="routines-attention"')).toBeGreaterThan(html.indexOf('data-sidebar-nav="automations"'));
    fixture.state.routineRuns = [{ id: "r", routineId: "daily", status: "failed", scheduledFor: 1, seenAt: 1 }];
    expect(render("icons").html).not.toContain('data-testid="routines-attention"');
  });

  it("leaves the dot off for a failed run whose automation or bot is gone, since Automations has nothing to open and clear", () => {
    fixture.advanced = true;
    fixture.state.routineRuns = [{ id: "r", routineId: "deleted-hook", webhookId: "deleted-hook", status: "failed", scheduledFor: 1 }];
    expect(render("icons").html).not.toContain('data-testid="routines-attention"');
    fixture.state.webhooks = [{ id: "deleted-hook", name: "Orders", botId: "scout", enabled: true }];
    expect(render("icons").html).toContain('data-testid="routines-attention"');
    fixture.state.bots = [];
    expect(render("icons").html).not.toContain('data-testid="routines-attention"');
  });

  it("shows Team map as its own button in the avatars-only column, with no Tools menu", () => {
    fixture.advanced = true;
    const { nodes: tree, html } = render("icons");
    expect(html).toContain('aria-label="Team map"');
    expect(html).not.toContain("aria-haspopup");
    const row = tree.find((node) => node.props.id === "team-map")!;
    (row.props.onClick as () => void)();
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "showTeamMap" });
  });

  it("draws icons with tooltips in the avatars-only density", () => {
    fixture.advanced = true;
    const { html } = render("icons");
    for (const label of ["Automations", "Team map"]) {
      expect(html).toContain(`aria-label="${label}" title="${label}"`);
      expect(html).not.toContain(`>${label}</span>`);
    }
  });

  it("draws no Tools header in the avatars-only density", () => {
    fixture.advanced = true;
    expect(render("icons").html).not.toContain(">Tools<");
  });
});

function renderBottom() {
  let tree!: ReturnType<typeof SidebarBottomButtons>;
  function Capture() { tree = SidebarBottomButtons(); return tree; }
  const html = renderToStaticMarkup(createElement(Capture));
  return { html, nodes: nodes(tree) };
}
describe("the bottom bar beside the profile", () => {
  it("carries no places: Apps, Automations and Team map are in the Tools popup", () => {
    fixture.advanced = true;
    const { html } = renderBottom();
    for (const id of ["apps", "automations", "team-map"]) expect(html).not.toContain(`data-sidebar-nav="${id}"`);
    expect(html).toContain("data-sidebar-bottom-buttons");
  });
});

describe("the tools layout preference", () => {
  it("changes nothing in the avatars-only column", () => {
    fixture.advanced = true;
    const rows = render("icons").html;
    expect(render("icons", { toolsLayout: "toolbar" }).html).toBe(rows);
    expect(rows).toContain('class="flex flex-col items-center gap-1"');
  });
});
