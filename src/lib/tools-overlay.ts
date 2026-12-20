import { useSyncExternalStore } from "react";

export type ToolsOverlay = "library" | "cli" | "ai" | "vscode" | "keychain" | "builder" | "botLibrary";

let current: ToolsOverlay | null = null;
const listeners = new Set<() => void>();

/** Which tool fills the main view in place of the chat (the libraries, AI subscriptions, builder, VS Code, Keychain), if any. */
export function showToolsOverlay(next: ToolsOverlay | null): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

export function useToolsOverlay(): ToolsOverlay | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => current, () => null);
}
