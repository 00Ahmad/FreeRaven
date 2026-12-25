import type { OfficeGoal, OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { earlierAttempts } from "@/lib/office/task-details";
import { FoldedText } from "./FoldedText";
import { PanelSection } from "./PanelSection";
import { RowLink } from "./RowLinks";

export function RevisionsSection({ row, goal, now }: { row: OfficeWorkRow; goal?: OfficeGoal; now: number }) {
  const attempts = earlierAttempts(row, goal);
  const count = row.revisions ?? 0;
  if (!count && !attempts.length && !row.parentId) return null;
  return (
    <PanelSection name="revisions" title={t("office.revisions")}>
      <p className="text-[13px] leading-[18px] text-ink-secondary">{count ? t("office.revised", { count }) : t("botPanel.none")}</p>
      {attempts.length > 0 && (
        <ol className="flex flex-col gap-2">
          {attempts.map((attempt) => (
            <li key={attempt.id} data-attempt={attempt.id}>
              <RowLink row={attempt} now={now} />
              {attempt.result && <FoldedText text={attempt.result} />}
            </li>
          ))}
        </ol>
      )}
    </PanelSection>
  );
}
