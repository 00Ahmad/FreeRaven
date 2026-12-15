import type { DesktopKey } from "./desktop-keys";

export interface DesktopRemote {
  connected: boolean;
  clipboard: string;
  type: (text: string) => void;
  paste: (text: string) => void;
  sendKey: (key: DesktopKey) => void;
}
