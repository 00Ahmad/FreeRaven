import { t } from "@/lib/i18n";
import { openKeychain } from "@/lib/open-keychain";
import { showToolsOverlay, useToolsOverlay, type ToolsOverlay } from "@/lib/tools-overlay";
import { useFeature } from "@/lib/use-feature";
import { useWebPanels } from "@/lib/web-panel-preferences";
import type { Action } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

import { useAutomationsNeedYou } from "../SidebarFooterNav";
import { TOOL_LOOKS, webPanelLook, type TileLook } from "./tile-look";
import { tileKey, toolTiles, type ToolId } from "./tool-tiles";

export type ToolTileEntry = TileLook & {
  key: string;
  label: string;
  active: boolean;
  attention: boolean;
  tourId?: string;
  open: () => void;
};

const OVERLAYS: readonly ToolId[] = ["library", "cli", "ai", "builder", "botLibrary", "vscode", "keychain"] satisfies ToolsOverlay[];
const isOverlay = (id: ToolId): id is ToolsOverlay => OVERLAYS.includes(id);

const TOUR_IDS: Partial<Record<ToolId, string>> = { automations: "nav-automations", apps: "nav-apps", "team-map": "team-tools" };

const VIEW_ACTIONS: Record<Exclude<ToolId, ToolsOverlay | "apps">, { view: string; action: Action }> = {
  automations: { view: "routines", action: { type: "showRoutines", view: "list" } },
  skills: { view: "skills", action: { type: "showSkills" } },
  "skill-burgers": { view: "skill-burgers", action: { type: "showSkillBurgers" } },
  "team-map": { view: "team-map", action: { type: "showTeamMap" } },
  "published-apps": { view: "published-apps", action: { type: "showPublishedApps" } },
  "team-files": { view: "team-files", action: { type: "showTeamFiles" } },
};

export function useToolTileEntries(): ToolTileEntry[] {
  const { activeView, pluginsOpen, team, webPanelId } = useStoreSelector((state) => ({ activeView: state.activeView, pluginsOpen: state.pluginsOpen, team: Boolean(state.config?.team), webPanelId: state.webPanelId }), sameFields);
  const dispatch = useStoreDispatch();
  const overlay = useToolsOverlay();
  const skillBurgers = useFeature("skillBurger");
  const webPanels = useWebPanels();
  const automationsNeedYou = useAutomationsNeedYou();
  return toolTiles({ skillBurgers, team, webPanels }).map((tile): ToolTileEntry => {
    const key = tileKey(tile);
    if (tile.kind === "web-panel") {
      const { panel } = tile;
      return { key, ...webPanelLook(Boolean(panel.page)), label: panel.name, attention: false,
        active: activeView === "web-panel" && webPanelId === panel.id, open: () => dispatch({ type: "showWebPanel", id: panel.id }) };
    }
    const { id } = tile;
    const { label, ...look } = TOOL_LOOKS[id];
    const base = { key, ...look, label: t(label), tourId: TOUR_IDS[id], attention: id === "automations" && automationsNeedYou };
    if (id === "apps") return { ...base, active: pluginsOpen, open: () => dispatch({ type: "togglePlugins", open: true }) };
    if (isOverlay(id)) {
      const active = overlay === id;
      return { ...base, active, open: () => id === "keychain" && !active ? openKeychain(dispatch) : showToolsOverlay(active ? null : id) };
    }
    const { view, action } = VIEW_ACTIONS[id];
    return { ...base, active: activeView === view, open: () => dispatch(action) };
  });
}
