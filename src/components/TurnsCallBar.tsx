import type { ReactNode } from "react";
import { Loader2, Square } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { CallNote } from "./CallNote";
import type { PushToTalk } from "@/lib/push-to-talk";
import { CallControlsRow } from "./call-controls/CallControlsRow";
import { PushToTalkButton } from "./call-controls/PushToTalkButton";
import { CALL_BAR, CALL_BUTTON } from "./call-controls/call-controls";
import type { KeyId } from "./keys/key-catalog";

export type TurnsPhase = "listening" | "sending" | "working" | "speaking";

const BARS = [0.55, 1, 0.75, 0.4];

function LevelMeter({ level }: { level: number }) {
  return (
    <span aria-hidden="true" data-call-level={level.toFixed(2)} className="flex h-4 w-5 shrink-0 items-center justify-between">
      {BARS.map((weight, index) => (
        <span
          key={index}
          className="h-full w-[3px] origin-center rounded-full bg-success transition-transform duration-100 motion-reduce:transition-none"
          style={{ transform: `scaleY(${(0.2 + 0.8 * Math.min(1, level * weight)).toFixed(2)})` }}
        />
      ))}
    </span>
  );
}

/** A Take turns call as a slim bar over the composer: who, how loud, what's happening, the words, and its controls. The
 * chat above it keeps showing what was said and answered. */
export function TurnsCallBar({
  callId, label, keysHint, avatar, name, phase, status, words, wordsQuiet, level, muted, reading, note, noteFix, error,
  pushToTalk, onMute, onEnd, onStopReading, onRetry,
}: {
  pushToTalk: PushToTalk;
  callId: string;
  label: string;
  keysHint: string;
  avatar: ReactNode;
  name: string;
  phase: TurnsPhase;
  status: string;
  words: string;
  wordsQuiet: boolean;
  level: number;
  muted: boolean;
  reading: boolean;
  note: string | null;
  noteFix: KeyId | null;
  error: string | undefined;
  onMute: () => void;
  onEnd: () => void;
  onStopReading: () => void;
  onRetry: () => void;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      title={keysHint}
      data-turns-call-bar={phase}
      className={CALL_BAR}
    >
      <span className="shrink-0">{avatar}</span>
      <span className="min-w-0 max-w-[10rem] shrink truncate font-medium" title={name}>{name}</span>
      <LevelMeter level={muted || phase !== "listening" ? 0 : level} />
      <span role="status" className="flex shrink-0 items-center gap-1 text-ink-secondary">
        {(phase === "working" || phase === "sending") && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
        {status}
      </span>
      {/* direction: rtl clips the oldest words (and puts the ellipsis) on the left; the text itself stays left-to-right. */}
      <span
        data-call-words
        className={cn(
          "order-last w-full min-w-0 truncate text-left [direction:rtl] sm:order-none sm:w-auto sm:flex-1",
          wordsQuiet ? "text-ink-tertiary" : "text-ink-secondary",
        )}
        title={words || undefined}
      >
        <bdi dir="ltr">{words}</bdi>
      </span>
      <CallControlsRow
        muted={muted}
        onMute={onMute}
        afterMute={pushToTalk.available && <PushToTalkButton pushToTalk={pushToTalk} disabled={muted || phase !== "listening"} />}
        onEnd={onEnd}
        endShortcut={{ aria: "Escape", text: "Esc" }}
      >
        {reading && (
          <button
            type="button"
            data-call-stop-reading
            aria-label={t("call.turns.stopReading")}
            aria-keyshortcuts="Space"
            title={`${t("call.turns.stopReading")} (Space)`}
            className={cn(CALL_BUTTON, "bg-raised text-ink hover:bg-raised-hover")}
            onClick={onStopReading}
          >
            <Square className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">{t("call.turns.stopReading")}</span>
          </button>
        )}
      </CallControlsRow>
      {note && <CallNote callId={callId} note={note} fix={noteFix} onRetry={onRetry} className="order-last w-full" />}
      {error && <span className="order-last w-full min-w-0 break-words text-[12px] text-danger">{error}</span>}
    </div>
  );
}
