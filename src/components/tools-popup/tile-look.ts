import { AppWindow, Bot, BrainCircuit, SquareTerminal, Code2, FolderTree, Globe, Wand, KeyRound, Library, LibraryBig, Puzzle, Rocket, Sparkles, UsersRound, Zap, type LucideIcon } from "lucide-react";

import type { LocaleKey } from "@/locales";

import type { ToolId } from "./tool-tiles";

export type TileLook = { Icon: LucideIcon; fill: string };

export const TOOL_LOOKS: Record<ToolId, TileLook & { label: LocaleKey }> = {
  automations: { Icon: Zap, fill: "bg-(--tile-orange)", label: "sidebar.nav.automations" },
  apps: { Icon: Puzzle, fill: "bg-(--tile-blue)", label: "sidebar.nav.apps" },
  skills: { Icon: Sparkles, fill: "bg-(--tile-purple)", label: "sidebar.nav.skills" },
  "skill-burgers": { Icon: Wand, fill: "bg-(--tile-coral)", label: "skillBurger.list.title" },
  library: { Icon: Library, fill: "bg-(--tile-teal)", label: "sidebar.nav.library" },
  cli: { Icon: SquareTerminal, fill: "bg-(--tile-silver)", label: "activityBar.cli" },
  ai: { Icon: BrainCircuit, fill: "bg-(--tile-purple)", label: "activityBar.ai" },
  builder: { Icon: Bot, fill: "bg-(--tile-cyan)", label: "sidebar.nav.builder" },
  botLibrary: { Icon: LibraryBig, fill: "bg-(--tile-green)", label: "builder.shelfTitle" },
  vscode: { Icon: Code2, fill: "bg-(--tile-chrome)", label: "sidebar.nav.vscode" },
  keychain: { Icon: KeyRound, fill: "bg-(--tile-yellow)", label: "sidebar.nav.keychain" },
  "team-map": { Icon: UsersRound, fill: "bg-(--tile-pink)", label: "sidebar.nav.teamMap" },
  "published-apps": { Icon: Rocket, fill: "bg-(--tile-red)", label: "sidebar.nav.publishedApps" },
  "team-files": { Icon: FolderTree, fill: "bg-(--tile-silver)", label: "sidebar.nav.teamFiles" },
};

export const webPanelLook = (page: boolean): TileLook => ({ Icon: page ? AppWindow : Globe, fill: "bg-(--tile-chrome)" });
