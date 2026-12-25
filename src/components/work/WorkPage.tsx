import { t } from "@/lib/i18n";
import { singlesIn } from "@/lib/office/departments";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { useShownGoals } from "../office/GoalMenu";
import { useOffice } from "../office/office-context";
import { countOf } from "../office/office-words";
import { WorkBoard } from "./WorkBoard";
import { WorkList } from "./WorkList";
import { DepartmentEmpty, OfficeEmpty, WorkLoading } from "./WorkStates";
import { WorkTools } from "./WorkTools";

function WorkBody() {
  const { view, error, department } = useOffice();
  const { layout } = useOfficeChoice();
  const { shown, picked } = useShownGoals();
  if (!view) return error ? null : <WorkLoading />;
  const singles = picked ? [] : singlesIn(view, department);
  const older = picked ? 0 : view.moreGoals ?? 0;
  const officeEmpty = view.goals.length === 0 && !view.singles?.length && !older;
  if (officeEmpty) return <OfficeEmpty />;
  const nothing = shown.length === 0 && singles.length === 0;
  return (
    <>
      {nothing ? <DepartmentEmpty />
        : layout === "board" ? <WorkBoard goals={shown} picked={picked} singles={singles} now={view.now} />
          : <WorkList goals={shown} singles={singles} now={view.now} />}
      {older > 0 && <p data-work-older className="px-2 text-center text-[12px] leading-4 text-ink-tertiary">{countOf("moreGoals", older)}</p>}
    </>
  );
}

export function WorkPage() {
  return (
    <div className="@container/work min-h-0 flex-1 overflow-y-auto">
      <h1 className="sr-only">{t("work.title")}</h1>
      <WorkTools />
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-3.5 px-5 py-4.5"><WorkBody /></div>
    </div>
  );
}
