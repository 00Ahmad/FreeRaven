import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { openBotBrowser } from "@/lib/map-browsing";
import type { TeamMapStatus } from "@/lib/team-map";
import { useShowThreads } from "@/lib/thread-preferences";
import type { Bot } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";

const DOT: Record<TeamMapStatus["tone"], string> = { success: "bg-success", warning: "bg-warning", danger: "bg-danger", idle: "bg-ink-tertiary" };

/** What the bot itself reports; the site its browser shows opens that browser. */
export function LiveStatus({ bot, name, status }: { bot: Bot; name: string; status: TeamMapStatus }) {
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const dot = <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", DOT[status.tone])} />;
  if (status.browsing) {
    const label = t("canvas.browsingOpen", { name, site: status.browsing });
    return (
      <button type="button" data-browsing-status aria-label={label} title={label}
        onClick={(event) => openBotBrowser(dispatch, bot, showThreads, event.currentTarget, event.detail === 0)}
        className="flex h-8 min-w-0 items-center gap-1.5 rounded-md px-1 text-[12px] leading-4 text-ink-secondary hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        {dot}<span className="truncate">{status.label}</span>
      </button>
    );
  }
  if (status.tone === "idle") return null;
  return <span data-bot-status={status.tone} className="flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-ink-secondary" title={status.label}>{dot}<span className="truncate">{status.label}</span></span>;
}
