import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { mapWhen } from "@/lib/team-map-time";
import type { LocaleKey } from "@/locales";
import { PanelSection } from "./PanelSection";

/** When the task started, and when it finished or, while it runs, when its bot last did something. */
export function TimesSection({ row, now }: { row: OfficeWorkRow; now: number }) {
  const ended = row.state === "done" || row.state === "stopped" || row.state === "failed";
  const all: ReadonlyArray<readonly [LocaleKey, number | undefined]> = [
    ["office.time.started", row.startedAt],
    ended ? ["office.time.finished", row.finishedAt] : ["office.time.lastActive", row.lastActivityAt],
  ];
  const times = all.filter((time): time is readonly [LocaleKey, number] => time[1] !== undefined);
  if (!times.length) return null;
  return (
    <PanelSection name="times" title={t("office.times")}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px] leading-[18px]">
        {times.map(([key, at]) => (
          <div key={key} className="contents">
            <dt className="text-ink-tertiary">{t(key)}</dt>
            <dd className="min-w-0 text-ink-secondary"><time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>{mapWhen(at, now)}</time></dd>
          </div>
        ))}
      </dl>
    </PanelSection>
  );
}
