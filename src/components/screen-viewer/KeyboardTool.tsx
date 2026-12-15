import { useState } from "react";
import { Keyboard, Send } from "lucide-react";

import { t } from "@/lib/i18n";
import type { DesktopRemote } from "./desktop-remote";
import { ScreenToolPopover } from "./ScreenToolPopover";

export function KeyboardTool({ remote }: { remote: DesktopRemote }) {
  const [text, setText] = useState("");
  return (
    <ScreenToolPopover Icon={Keyboard} label={t("desktopViewer.keyboard")} disabled={!remote.connected}>
      {() => (
        <form
          className="flex min-w-0 items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (!remote.connected || !text) return;
            remote.type(text);
            setText("");
          }}
        >
          <input
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={4096}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={t("desktopViewer.text")}
            aria-label={t("desktopViewer.text")}
            className="min-w-0 flex-1 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-focus"
          />
          <button type="submit" disabled={!remote.connected || !text} title={t("desktopViewer.send")} aria-label={t("desktopViewer.send")}
            className="flex items-center rounded-lg bg-control px-2.5 py-1.5 text-ink hover:bg-raised-hover focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50">
            <Send size={14} aria-hidden="true" />
          </button>
        </form>
      )}
    </ScreenToolPopover>
  );
}
