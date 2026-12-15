import type RFB from "@novnc/novnc";

import type { LocaleKey } from "@/locales";

export type DesktopKey = "tab" | "escape" | "ctrlAltDel";

export const DESKTOP_KEYS: ReadonlyArray<{ id: DesktopKey; label: LocaleKey }> = [
  { id: "tab", label: "desktopViewer.keyTab" },
  { id: "escape", label: "desktopViewer.keyEscape" },
  { id: "ctrlAltDel", label: "desktopViewer.keyCtrlAltDel" },
];

/** X11 keysyms, as noVNC sends them. */
const KEYSYM = { tab: [0xff09, "Tab"], escape: [0xff1b, "Escape"] } as const;

export function sendDesktopKey(rfb: Pick<RFB, "sendKey" | "sendCtrlAltDel">, key: DesktopKey): void {
  if (key === "ctrlAltDel") return rfb.sendCtrlAltDel();
  const [keysym, code] = KEYSYM[key];
  rfb.sendKey(keysym, code);
}
