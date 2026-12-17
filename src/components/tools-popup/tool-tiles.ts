export type ToolId =
  | "automations"
  | "apps"
  | "skills"
  | "skill-burgers"
  | "library"
  | "cli"
  | "ai"
  | "builder"
  | "botLibrary"
  | "vscode"
  | "keychain"
  | "team-map"
  | "published-apps"
  | "team-files";

export type ToolTile<Panel extends { id: string }> =
  | { kind: "tool"; id: ToolId }
  | { kind: "web-panel"; panel: Panel };

export const TOOL_COLUMNS = 4;

export function toolTiles<Panel extends { id: string }>({ skillBurgers, team, webPanels }: {
  skillBurgers: boolean;
  team: boolean;
  webPanels: readonly Panel[];
}): ToolTile<Panel>[] {
  const ids: ToolId[] = [
    "automations", "apps", "skills",
    ...(skillBurgers ? ["skill-burgers" as const] : []),
    "library", "builder", "botLibrary", "vscode", "keychain", "team-map", "published-apps",
    ...(team ? ["team-files" as const] : []),
  ];
  return [...ids.map((id) => ({ kind: "tool" as const, id })), ...webPanels.map((panel) => ({ kind: "web-panel" as const, panel }))];
}

export const tileKey = (tile: ToolTile<{ id: string }>): string => tile.kind === "tool" ? tile.id : `web-panel-${tile.panel.id}`;

export type GridMove = { key: string; shift?: boolean };

export function nextTileIndex({ key, shift = false }: GridMove, current: number, count: number, columns: number, rtl = false): number | null {
  if (count === 0) return null;
  const forward = (step: number) => current < 0 ? (step > 0 ? 0 : count - 1) : (current + step + count) % count;
  const lastRowStart = Math.floor((count - 1) / columns) * columns;
  switch (key) {
    case "Tab": return forward(shift ? -1 : 1);
    case "ArrowRight": return forward(rtl ? -1 : 1);
    case "ArrowLeft": return forward(rtl ? 1 : -1);
    case "Home": return 0;
    case "End": return count - 1;
    case "ArrowDown": {
      if (current < 0) return 0;
      if (current + columns < count) return current + columns;
      return current < lastRowStart ? count - 1 : current % columns;
    }
    case "ArrowUp": {
      if (current < 0) return count - 1;
      if (current - columns >= 0) return current - columns;
      const below = lastRowStart + (current % columns);
      return below < count ? below : below - columns;
    }
    default: return null;
  }
}

type Box = { left: number; right: number; top: number; bottom: number };
type Size = { width: number; height: number };

const EDGE = 8;
const GAP = 6;

export function toolsPopupPosition(anchor: Box, popup: Size, viewport: Size, rtl = false): { left: number; top: number; below: boolean } {
  const start = rtl ? anchor.right - popup.width : anchor.left;
  const left = Math.min(Math.max(start, EDGE), Math.max(EDGE, viewport.width - popup.width - EDGE));
  const below = anchor.bottom + GAP + popup.height <= viewport.height - EDGE || anchor.top - GAP - popup.height < EDGE;
  const wanted = below ? anchor.bottom + GAP : anchor.top - GAP - popup.height;
  return { left, top: Math.min(Math.max(wanted, EDGE), Math.max(EDGE, viewport.height - popup.height - EDGE)), below };
}
