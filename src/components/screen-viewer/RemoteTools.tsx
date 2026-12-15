import { t } from "@/lib/i18n";
import { ClipboardTool } from "./ClipboardTool";
import { DESKTOP_KEYS } from "./desktop-keys";
import type { DesktopRemote } from "./desktop-remote";
import { KeyboardTool } from "./KeyboardTool";
import { screenToolClass } from "./ScreenToolbar";

export function RemoteTools({ remote }: { remote: DesktopRemote }) {
  return (
    <>
      <KeyboardTool remote={remote} />
      <ClipboardTool remote={remote} />
      {DESKTOP_KEYS.map((key) => (
        <button key={key.id} type="button" disabled={!remote.connected} onClick={() => remote.sendKey(key.id)} className={screenToolClass()}>
          {t(key.label)}
        </button>
      ))}
    </>
  );
}
