import { liveActivityLabel, sidebarMessage } from "@/lib/live-activity";
import type { Bot } from "@/state/store";

export function ComputerActivityLine({ bot }: { bot: Pick<Bot, "busy" | "messages"> }) {
  if (!bot.busy) return null;
  const label = liveActivityLabel(sidebarMessage(bot.messages.at(-1)));
  return (
    <span data-computer-activity="" role="status" title={label} className="flex min-w-0 items-center gap-1.5 truncate text-[11px] text-ink">
      <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-success motion-reduce:animate-none" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}
