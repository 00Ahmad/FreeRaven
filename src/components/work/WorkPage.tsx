import { t } from "@/lib/i18n";
import { singlesIn } from "@/lib/office/departments";
import { goalMatches, isFiltering, rowMatches } from "@/lib/office/office-find";
import { useOfficeFilter } from "@/lib/office/office-find-store";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { useShownGoals } from "../office/GoalMenu";
import { LiveReadNotice } from "../office/LiveReadNotice";
import { NoMatches } from "../office/OfficeFindBar";
import { useOffice } from "../office/office-context";
import { countOf } from "../office/office-words";
import { WorkBoard } from "./WorkBoard";
import { WorkList } from "./WorkList";
import { DepartmentEmpty, OfficeEmpty, WorkLoading } from "./WorkStates";
import { WorkTools } from "./WorkTools";

function WorkBody() {
  const { view, now, live, department } = useOffice();
  const { layout } = useOfficeChoice();
  const { shown: all, picked } = useShownGoals();
  const filter = useOfficeFilter(department);
  if (!view) return live.stale ? null : <WorkLoading />;
  const shown = all.filter((goal) => goalMatches(filter, goal, department));
  const singles = (picked ? [] : singlesIn(view, department)).filter((row) => rowMatches(filter, row));
  const older = picked ? 0 : view.moreGoals ?? 0;
  const officeEmpty = view.goals.length === 0 && !view.singles?.length && !older;
  if (officeEmpty) return <OfficeEmpty />;
  const nothing = shown.length === 0 && singles.length === 0;
  return (
    <>
      {nothing && isFiltering(filter) ? <NoMatches department={department} />
        : nothing ? <DepartmentEmpty />
        : layout === "board" ? <WorkBoard goals={shown} picked={picked} singles={singles} now={now} />
          : <WorkList goals={shown} singles={singles} now={now} />}
      {older > 0 && <p data-work-older className="px-2 text-center text-[12px] leading-4 text-ink-tertiary">{countOf("moreGoals", older)}</p>}
    </>
  );
}

export function WorkPage() {
  const { live } = useOffice();
  return (
    <div data-live-stale={live.stale || undefined} className="flex min-h-0 flex-1 flex-col">
      <LiveReadNotice reads={[live]} />
      <div className="@container/work min-h-0 flex-1 overflow-y-auto">
        <h1 className="sr-only">{t("work.title")}</h1>
        <WorkTools />
        <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-3.5 px-5 py-4.5"><WorkBody /></div>
      </div>
    </div>
  );
}
