import { X } from "lucide-react";

import type { TeamMapSinceLooked } from "../../../shared/team-map";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { mapWhen } from "@/lib/team-map-time";

const PART = "whitespace-nowrap tabular-nums";

/** What finished, failed and came to need the person since they last looked; nothing when none of it happened. */
export function SinceLooked({ since, now, onShow, onDismiss }: { since?: TeamMapSinceLooked; now: number; onShow: () => void; onDismiss: () => void }) {
  if (!since || since.finished + since.failed + since.needYou === 0) return null;
  const parts = [
    since.finished > 0 && <span key="finished" data-since-finished className={cn(PART, "text-ink")}>{t("canvas.since.finished", { count: since.finished })}</span>,
    since.failed > 0 && <span key="failed" data-since-failed className={cn(PART, "text-danger")}>{t("canvas.since.failed", { count: since.failed })}</span>,
    since.needYou > 0 && <span key="needYou" data-since-need-you className={cn(PART, "text-warning")}>{t("canvas.since.needYou", { count: since.needYou })}</span>,
  ].filter(Boolean);
  return (
    <section data-since-looked aria-label={t("canvas.since.title")}
      className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-hairline/50 bg-card py-1 ps-3.5 pe-1 text-[13px] leading-[18px] shadow-sm">
      <span className="font-medium text-ink">{t("canvas.since.title")} <span className="font-normal text-ink-secondary">({mapWhen(since.since, now)})</span></span>
      {parts.map((part, index) => <span key={index} className="flex items-center gap-2"><span aria-hidden="true" className="text-ink-tertiary">·</span>{part}</span>)}
      <span className="ms-auto flex items-center gap-0.5">
        <button type="button" data-since-show onClick={onShow} className="ui-button ui-button-sm touch:min-h-10">{t("canvas.since.show")}</button>
        <button type="button" data-since-dismiss onClick={onDismiss} aria-label={t("common.close")} title={t("common.close")}
          className="flex size-8 items-center justify-center rounded-md text-ink-secondary hover:bg-control hover:text-ink touch:size-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          <X size={14} aria-hidden="true" /></button>
      </span>
    </section>
  );
}
