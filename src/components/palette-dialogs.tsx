import { useSyncExternalStore } from "react";

import { AccountsSheet } from "./AccountMenu";
import { AboutDialog } from "./lazy-views";
import { SignOutDialog } from "./sign-out/SignOutDialog";

type PaletteDialog = "about" | "sign-out:desktop" | "sign-out:browser" | { accountsNote: string };

let shown: PaletteDialog | null = null;
const listeners = new Set<() => void>();
const set = (next: PaletteDialog | null) => { shown = next; for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const openPaletteDialog = (dialog: PaletteDialog): void => set(dialog);

export function PaletteDialogHost() {
  const dialog = useSyncExternalStore(subscribe, () => shown, () => null);
  if (dialog === "about") return <AboutDialog open onClose={() => set(null)} />;
  if (dialog === "sign-out:desktop" || dialog === "sign-out:browser") return <SignOutDialog choice={dialog === "sign-out:desktop" ? "desktop" : "browser"} onClose={() => set(null)} />;
  if (dialog) return <AccountsSheet note={dialog.accountsNote} onClose={() => set(null)} />;
  return null;
}
