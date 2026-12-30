import { CalendarDays, ChevronDown } from "lucide-react";

import { OFFICE_RANGES, type OfficeRange } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import type { LocaleKey } from "@/locales";
import { Segmented } from "../bot-panel/rows";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";

const RANGE: Record<OfficeRange, LocaleKey> = { today: "office.range.today", week: "office.range.week", all: "office.range.all" };

function RangeMenu({ range }: { range: OfficeRange }) {
  return (
    <SidebarPopoverMenu
      items={OFFICE_RANGES.map((value) => ({ key: value, label: t(RANGE[value]), checked: value === range, active: value === range, onSelect: () => chooseOffice({ range: value }) }))}
      align="end"
      ariaLabel={t("office.range")}
      triggerLabel={`${t(RANGE[range])}. ${t("office.range")}`}
      triggerClassName="ui-button ui-button-sm h-8 touch:min-h-10"
      renderTrigger={() => (
        <span data-range-menu className="flex items-center gap-1.5">
          <CalendarDays size={14} aria-hidden="true" className="shrink-0" />{t(RANGE[range])}<ChevronDown size={14} aria-hidden="true" className="shrink-0" />
        </span>
      )}
    />
  );
}

/** How far back the office looks, shared by Work and both maps. `compact` keeps it a menu at every width. */
export function RangeChoice({ compact = false }: { compact?: boolean }) {
  const { range } = useOfficeChoice();
  if (compact) return <div className="shrink-0"><RangeMenu range={range} /></div>;
  return (
    <>
      <div className="hidden shrink-0 min-[1600px]:block">
        <Segmented attr="data-work-range" label={t("office.range")} value={range} onChange={(next) => chooseOffice({ range: next })}
          options={OFFICE_RANGES.map((value) => ({ value, label: <span className="px-1.5">{t(RANGE[value])}</span> }))} />
      </div>
      <div className="shrink-0 min-[1600px]:hidden"><RangeMenu range={range} /></div>
    </>
  );
}
