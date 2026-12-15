import { Mic } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { pushToTalkKeys, type PushToTalk } from "@/lib/push-to-talk";
import { CALL_BUTTON, titled } from "./call-controls";

export function PushToTalkButton({ pushToTalk, disabled }: { pushToTalk: PushToTalk; disabled: boolean }) {
  const label = t("call.turns.pushToTalk");
  return (
    <button
      type="button"
      data-call-push-to-talk=""
      disabled={disabled}
      aria-pressed={pushToTalk.active}
      aria-label={label}
      aria-keyshortcuts="Control+Alt"
      title={titled(label, { aria: "Control+Alt", text: pushToTalkKeys() })}
      className={cn(CALL_BUTTON, "touch-none select-none disabled:opacity-60", pushToTalk.active ? "bg-success/20 text-ink" : "text-ink-secondary hover:text-ink")}
      onPointerDown={(event) => {
        if (event.button !== 0 || !pushToTalk.press()) return;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={pushToTalk.release}
      onPointerCancel={pushToTalk.release}
      onLostPointerCapture={pushToTalk.release}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.repeat) return;
        event.preventDefault();
        pushToTalk.press();
      }}
      onKeyUp={(event) => {
        if (event.key === "Enter") pushToTalk.release();
      }}
      onBlur={pushToTalk.release}
    >
      <Mic className="size-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
