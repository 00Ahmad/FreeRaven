import type { OfficeGoal } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import { useOffice } from "../office/office-context";
import { countOf } from "../office/office-words";
import { useOpenWork } from "./use-open-work";

export function BoardHead({ goals, tally }: { goals: readonly OfficeGoal[]; tally: { approved: number; total: number } }) {
  const { department, sections } = useOffice();
  const openWork = useOpenWork();
  const section = sections.find((each) => each.key === department);
  const chief = section?.chiefs[0];
  const meta = [
    ...(chief ? [t("office.chiefIs", { name: chief.name })] : []),
    countOf("goals", goals.length),
    t("office.approvedOf", tally),
  ].join(" · ");
  return (
    <div data-board-head className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-semibold leading-[22px] text-ink">{section?.name ?? t("office.department.all")}</h2>
        <p title={meta} className="truncate text-[12px] leading-4 tabular-nums text-ink-secondary">{meta}</p>
      </div>
      {chief && (
        <button type="button" data-open-chief aria-label={t("canvas.openBotChat", { name: chief.name })} onClick={() => openWork({ botId: chief.id, threadId: chief.threadId })} className="ui-button ui-button-sm shrink-0">
          {t("office.openChat")}
        </button>
      )}
    </div>
  );
}
