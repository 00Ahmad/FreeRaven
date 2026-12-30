import type { TeamMapBotHealth } from "../../../shared/team-map";
import { t } from "@/lib/i18n";
import { mapWhen } from "@/lib/team-map-time";

/** A card's failed-run count and, with `lastActive`, when the bot last had a message. */
export function CardPulse({ health, now, lastActive }: { health?: TeamMapBotHealth; now: number; lastActive: boolean }) {
  if (!health) return null;
  const when = lastActive && health.lastActiveAt !== undefined ? mapWhen(health.lastActiveAt, now) : null;
  return (
    <>
      {when && <span data-card-last-active className="min-w-0 truncate px-1 text-[12px] leading-4 text-ink-secondary">{t("canvas.lastActive", { when })}</span>}
      {health.failed > 0 && <span data-card-failed className="ui-chip shrink-0 bg-danger/10 text-danger tabular-nums">
        {health.failed === 1 ? t("canvas.failedRunOne") : t("canvas.failedRuns", { count: health.failed })}</span>}
    </>
  );
}
