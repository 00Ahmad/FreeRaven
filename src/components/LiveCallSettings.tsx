import { useCallback } from "react";

import { t } from "@/lib/i18n";
import { LiveCallSettingsFields, type LiveCallSettingsBot } from "./LiveCallSettingsFields";

export function LiveCallSettings({ bot, onClose }: { bot?: LiveCallSettingsBot; onClose: () => void }) {
  // Stable, so this callback ref runs once when the popover mounts, not on every save.
  const focusOnOpen = useCallback((dialog: HTMLDivElement | null) => {
    dialog?.querySelector<HTMLElement>("select, input, button")?.focus();
  }, []);

  return (
    <div
      ref={focusOnOpen}
      role="dialog"
      tabIndex={-1}
      aria-label={t("call.live.settings")}
      className="flex w-[300px] max-w-[90vw] flex-col gap-3 rounded-xl border border-hairline bg-panel p-3 text-[13px] text-ink shadow-lg"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      <LiveCallSettingsFields bot={bot} />
    </div>
  );
}
