import type { OfficeGoal, OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { rowRelations } from "@/lib/office/task-details";
import type { LocaleKey } from "@/locales";
import { PanelSection } from "./PanelSection";
import { RowLinks } from "./RowLinks";

export function RowsSection({ name, title, rows, now, hidden = 0 }: { name: string; title: LocaleKey; rows: readonly OfficeWorkRow[]; now: number; hidden?: number }) {
  if (!rows.length && !hidden) return null;
  return (
    <PanelSection name={name} title={t(title)}>
      {rows.length > 0 && <RowLinks rows={rows} now={now} />}
      {hidden > 0 && <p data-hidden-needs className="text-[12px] leading-4 text-ink-tertiary">{hidden === 1 ? t("work.hiddenOne") : t("work.hidden", { count: hidden })}</p>}
    </PanelSection>
  );
}

export function RelationSections({ row, goal, now }: { row: OfficeWorkRow; goal?: OfficeGoal; now: number }) {
  const { handedTo, needsFirst, neededBy } = rowRelations(row, goal);
  return (
    <>
      <RowsSection name="needs" title="office.needsFirstTitle" rows={needsFirst} hidden={row.hiddenNeeds} now={now} />
      <RowsSection name="needed-by" title="office.neededBy" rows={neededBy} now={now} />
      <RowsSection name="handed-to" title="office.handedTo" rows={handedTo} now={now} />
    </>
  );
}
