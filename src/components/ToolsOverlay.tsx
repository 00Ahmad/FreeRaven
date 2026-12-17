import { useEffect } from "react";

import { t } from "@/lib/i18n";
import { showToolsOverlay, useToolsOverlay, type ToolsOverlay } from "@/lib/tools-overlay";
import { AuthenticatorPanel } from "./AuthenticatorPanel";
import { VaultSettings } from "./VaultSettings";
import { BotBuilderPanel } from "./BotBuilderPanel";
import { BotLibraryPanel } from "./bot-library/BotLibraryPanel";
import { VsCodePanel } from "./VsCodePanel";
import { AiSubscriptionsPane } from "./activity-bar/AiSubscriptionsPane";
import { CliLibraryPane } from "./activity-bar/CliLibraryPane";
import { McpLibraryPane } from "./activity-bar/McpLibraryPane";

const TITLES: Record<ToolsOverlay, Parameters<typeof t>[0]> = {
  library: "activityBar.mcp", cli: "activityBar.cli", ai: "activityBar.ai", vscode: "tools.vscode", builder: "tools.builder", botLibrary: "builder.shelfTitle", keychain: "tools.keychain",
};

/** The tool the activity bar picked, drawn in the main view where the chat was: the libraries, AI subscriptions, builder, VS Code and Keychain. */
export function ToolsOverlayHost() {
  const open = useToolsOverlay();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]")) return;
      showToolsOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open) return null;
  const title = t(TITLES[open]);
  const own = open === "library" || open === "cli" || open === "ai";
  return (
    <main data-tool-view={open} aria-label={title} className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-app text-ink">
      {own ? (
        <>
          {open === "library" && <McpLibraryPane />}
          {open === "cli" && <CliLibraryPane />}
          {open === "ai" && <AiSubscriptionsPane />}
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl px-6 py-5">
            <h1 className="mb-4 text-[17px] font-semibold leading-6 tracking-[-0.01em]">{title}</h1>
            {open === "vscode" && <VsCodePanel />}
            {open === "builder" && <BotBuilderPanel />}
            {open === "botLibrary" && <BotLibraryPanel />}
            {open === "keychain" && <div className="flex flex-col gap-6"><VaultSettings /><AuthenticatorPanel /></div>}
          </div>
        </div>
      )}
    </main>
  );
}
