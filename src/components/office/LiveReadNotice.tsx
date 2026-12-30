import { useEffect, useState } from "react";
import { TriangleAlert, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { intlLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { OFFICE_CLOCK_MS, OfficeTools } from "./office-context";
import type { LiveRead } from "./use-live-read";

type Reads = readonly LiveRead<unknown>[];

/** While any read fails, when the server last answered them all (null if one never answered); undefined while none fails. */
export function lastAnswered(reads: Reads): number | null | undefined {
  const failing = reads.filter((read) => read.stale);
  if (!failing.length) return undefined;
  const times = failing.map((read) => read.answeredAt);
  return times.includes(null) ? null : Math.min(...times as number[]);
}

export function updatedLabel(answeredAt: number | null | undefined, now: number): string {
  const minutes = answeredAt == null ? 0 : Math.floor((now - answeredAt) / 60_000);
  if (minutes < 1) return t("office.updatedNow");
  return minutes < 60 ? t("office.updatedMinutes", { count: minutes }) : t("office.updatedHours", { count: Math.floor(minutes / 60) });
}

function outageLine(answeredAt: number | null, now: number): string {
  if (answeredAt === null || now - answeredAt < 60_000) return t("office.offlineGreyed");
  return t("office.offlineLooked", { when: localizedRelativeTime(answeredAt, intlLocale(), now) });
}

function useClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), OFFICE_CLOCK_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

/** The page's freshness: "Updated just now" in the header, and while the server can't be reached, one warning with Try
 * again that stays put away once closed until the next outage. */
export function LiveReadNotice({ reads }: { reads: Reads }) {
  const answeredAt = lastAnswered(reads);
  const stale = answeredAt !== undefined;
  const now = useClock(stale);
  const problem = reads.some((read) => read.problem);
  return (
    <>
      {answeredAt !== null && reads.some((read) => read.data !== null) && (
        <OfficeTools>
          <span data-live-updated={stale ? "stale" : "current"} className={cn("whitespace-nowrap text-[12px] leading-4 max-sm:hidden", stale ? "text-warning" : "text-ink-tertiary")}>{updatedLabel(answeredAt, now)}</span>
        </OfficeTools>
      )}
      {problem && (
        <div role="alert" className="mx-4 mt-3 flex shrink-0 items-center gap-2.5 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2 text-[13px] leading-5 text-ink">
          <TriangleAlert size={15} aria-hidden="true" className="shrink-0 text-warning" />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">{t("office.offline")}</span>
            {" "}{outageLine(answeredAt ?? null, now)}
          </p>
          <button type="button" className="ui-button ui-button-sm shrink-0" onClick={() => { for (const read of reads) read.refresh(); }}>{t("common.tryAgain")}</button>
          <button type="button" aria-label={t("common.close")} className="shrink-0 rounded p-1 text-ink-secondary hover:bg-warning/10" onClick={() => { for (const read of reads) read.dismiss(); }}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
