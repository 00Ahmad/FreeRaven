import { Columns3, List, type LucideIcon } from "lucide-react";

import { t } from "@/lib/i18n";
import { chooseOffice, useOfficeChoice, type WorkLayout } from "@/lib/office/view-choice";
import type { LocaleKey } from "@/locales";
import { Segmented } from "../bot-panel/rows";
import { GoalMenu } from "../office/GoalMenu";
import { OfficeTools } from "../office/office-context";
import { RangeChoice } from "../office/RangeChoice";

const LAYOUTS: ReadonlyArray<{ layout: WorkLayout; label: LocaleKey; Icon: LucideIcon }> = [
  { layout: "list", label: "office.list", Icon: List },
  { layout: "board", label: "office.board", Icon: Columns3 },
];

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
  const { layout } = useOfficeChoice();
  return <OfficeTools><GoalMenu /><RangeChoice /><LayoutChoice layout={layout} /></OfficeTools>;
}
