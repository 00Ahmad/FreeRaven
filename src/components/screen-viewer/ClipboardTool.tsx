import { useId } from "react";
import { Clipboard } from "lucide-react";

import { t } from "@/lib/i18n";
import type { DesktopRemote } from "./desktop-remote";
import { ScreenToolPopover } from "./ScreenToolPopover";

export function ClipboardTool({ remote }: { remote: DesktopRemote }) {
  const id = useId();
  return (
    <ScreenToolPopover Icon={Clipboard} label={t("desktopViewer.clipboard")} disabled={!remote.connected}>
      {() => (
        <>
          <label className="mb-2 block text-[12px] leading-relaxed text-ink-secondary" htmlFor={id}>{t("desktopViewer.clipboardHint")}</label>
          <textarea
            id={id}
            autoFocus
            rows={4}
            maxLength={65536}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={remote.clipboard}
            onChange={(event) => remote.paste(event.target.value)}
            className="w-full resize-y rounded-lg border border-hairline bg-inset p-2.5 text-[13px] text-ink outline-none focus:border-focus"
          />
        </>
      )}
    </ScreenToolPopover>
  );
}
