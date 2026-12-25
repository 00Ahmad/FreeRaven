import type { OfficePlan, OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { isOpenRow, quietMs } from "@/lib/office/status";
import { statusLabel, stepLine } from "../office-words";
import { CheckIn } from "./CheckIn";
import { PanelSection } from "./PanelSection";

export function RightNow({ row, plan, now }: { row: OfficeWorkRow; plan?: OfficePlan; now: number }) {
  const silent = quietMs(row, now);
  const step = stepLine(plan);
  if (!isOpenRow(row) || (silent === undefined && !step)) return null;
  return (
    <PanelSection name="now" title={t("office.rightNow")}>
      {step && <p dir="auto" className="break-words text-[13px] leading-[18px] text-ink">{step}</p>}
      {silent !== undefined && <CheckIn row={row} silence={statusLabel("quiet", silent)} />}
    </PanelSection>
  );
}
