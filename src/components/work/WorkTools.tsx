import { CalendarDays, ChevronDown, Columns3, List, type LucideIcon } from "lucide-react";

import { OFFICE_RANGES, type OfficeRange } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { chooseOffice, useOfficeChoice, type WorkLayout } from "@/lib/office/view-choice";
import type { LocaleKey } from "@/locales";
import { Segmented } from "../bot-panel/rows";
import { GoalMenu } from "../office/GoalMenu";
import { OfficeTools } from "../office/office-context";
import { SidebarPopoverMenu } from "../SidebarPopoverMenu";

const RANGE: Record<OfficeRange, LocaleKey> = { today: "office.range.today", week: "office.range.week", all: "office.range.all" };
const LAYOUTS: ReadonlyArray<{ layout: WorkLayout; label: LocaleKey; Icon: LucideIcon }> = [
  { layout: "list", label: "office.list", Icon: List },
  { layout: "board", label: "office.board", Icon: Columns3 },
];

function RangeChoice({ range }: { range: OfficeRange }) {
  return (
    <>
      <div className="hidden shrink-0 min-[1600px]:block">
        <Segmented attr="data-work-range" label={t("office.range")} value={range} onChange={(next) => chooseOffice({ range: next })}
          options={OFFICE_RANGES.map((value) => ({ value, label: <span className="px-1.5">{t(RANGE[value])}</span> }))} />
      </div>
      <div className="shrink-0 min-[1600px]:hidden">
        <SidebarPopoverMenu
          items={OFFICE_RANGES.map((value) => ({ key: value, label: t(RANGE[value]), checked: value === range, active: value === range, onSelect: () => chooseOffice({ range: value }) }))}
          align="end"
          ariaLabel={t("office.range")}
          triggerLabel={`${t(RANGE[range])}. ${t("office.range")}`}
          triggerClassName="ui-button ui-button-sm"
          renderTrigger={() => (
            <span data-range-menu className="flex items-center gap-1.5">
              <CalendarDays size={14} aria-hidden="true" className="shrink-0" />{t(RANGE[range])}<ChevronDown size={14} aria-hidden="true" className="shrink-0" />
            </span>
          )}
        />
      </div>
    </>
  );
}

function LayoutChoice({ layout }: { layout: WorkLayout }) {
  return (
    <div className="shrink-0">
      <Segmented attr="data-work-layout" label={t("office.layout")} value={layout} onChange={(next) => chooseOffice({ layout: next })}
        options={LAYOUTS.map((each) => ({
          value: each.layout, tooltip: t(each.label),
          label: <span className="flex items-center gap-1.5 px-1.5"><each.Icon size={14} aria-hidden="true" className="shrink-0" /><span className="max-[1399px]:sr-only">{t(each.label)}</span></span>,
        }))} />
    </div>
  );
}

export function WorkTools() {
  const { range, layout } = useOfficeChoice();
  return <OfficeTools><GoalMenu /><RangeChoice range={range} /><LayoutChoice layout={layout} /></OfficeTools>;
}
