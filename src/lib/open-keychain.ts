import type { Action } from "@/state/store";
import { showToolsOverlay } from "./tools-overlay";

/** Keychain is the Vault's saved logins: it opens Settings → Vault, or its own overlay on a paired client, whose Settings has no Vault. */
export function openKeychain(dispatch: (action: Action) => void): void {
  if (window.ogb?.remoteClient?.active === true) { showToolsOverlay("keychain"); return; }
  showToolsOverlay(null);
  dispatch({ type: "toggleAppSettings", open: true, section: "vault" });
}
