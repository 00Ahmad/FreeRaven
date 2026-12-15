import type { ReactNode } from "react";
import { Mic, MicOff, PhoneOff } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { CallMoreButton } from "./CallMoreButton";
import { CALL_BUTTON, titled, type CallShortcut } from "./call-controls";

export function CallControlsRow({ muted, onMute, muteShortcut, afterMute, onEnd, endDisabled = false, endShortcut, settings, children }: {
  muted: boolean;
  onMute: () => void;
  muteShortcut?: CallShortcut;
  afterMute?: ReactNode;
  onEnd: () => void;
  endDisabled?: boolean;
  endShortcut?: CallShortcut;
  settings?: (close: () => void) => ReactNode;
  children?: ReactNode;
}) {
  const muteLabel = muted ? t("call.live.unmute") : t("call.live.mute");
  const hangUp = t("call.live.hangUp");
  return (
    <span className="ms-auto flex shrink-0 items-center gap-1">
      {children}
      <button
        type="button"
        aria-pressed={muted}
        aria-label={muteLabel}
        aria-keyshortcuts={muteShortcut?.aria}
        title={titled(muteLabel, muteShortcut)}
        className={cn(CALL_BUTTON, muted ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink")}
        onClick={onMute}
      >
        {muted ? <MicOff className="size-3.5" aria-hidden="true" /> : <Mic className="size-3.5" aria-hidden="true" />}
        <span className="hidden sm:inline">{muteLabel}</span>
      </button>
      {afterMute}
      {settings && <CallMoreButton settings={settings} />}
      <button
        type="button"
        disabled={endDisabled}
        aria-label={hangUp}
        aria-keyshortcuts={endShortcut?.aria}
        title={titled(hangUp, endShortcut)}
        className={cn(CALL_BUTTON, "bg-danger text-danger-ink hover:brightness-110 disabled:opacity-60")}
        onClick={onEnd}
      >
        <PhoneOff className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">{hangUp}</span>
      </button>
    </span>
  );
}
