import { OFFICE_RANGES, type OfficeRange } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import { countOf } from "../office/office-words";

const WIDER: Record<OfficeRange, LocaleKey | undefined> = { today: undefined, week: "office.showWeek", all: "office.showAll" };

/** Goals the server left out, with a way to the next longer range while there is one. */
export function OlderGoals({ count, className }: { count: number; className?: string }) {
  const { range } = useOfficeChoice();
  if (count <= 0) return null;
  const wider = OFFICE_RANGES[OFFICE_RANGES.indexOf(range) + 1];
  const label = wider && WIDER[wider];
  return (
    <p data-map-older={count} className={cn("pointer-events-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-4 text-ink-secondary", className)}>
      <span>{countOf("moreGoals", count)}</span>
      {wider && label && (
        <button type="button" data-map-wider={wider} onClick={() => chooseOffice({ range: wider })} className="ui-button ui-button-sm touch:min-h-10">{t(label)}</button>
      )}
    </p>
  );
}
