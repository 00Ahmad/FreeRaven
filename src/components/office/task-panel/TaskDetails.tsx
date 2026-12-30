import type { OfficeGoal, OfficeWorkRow, OfficeWorkView } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { holdingCount, liveRows } from "@/lib/office/project-map-rows";
import { alsoHas, rowPlan } from "@/lib/office/task-details";
import { useRowActions } from "../use-row-actions";
import { AskBox } from "./AskBox";
import { FilesSection } from "./FilesSection";
import { FoldedText } from "./FoldedText";
import { PanelFooter } from "./PanelFooter";
import { PanelHeader, type TaskStep } from "./PanelHeader";
import { PanelSection } from "./PanelSection";
import { PlanSection } from "./PlanSection";
import { RelationSections, RowsSection } from "./RelationSections";
import { ChecksSection, HistorySection } from "./ReviewSections";
import { RevisionsSection } from "./RevisionsSection";
import { RightNow } from "./RightNow";
import { TaskHeading } from "./TaskHeading";
import { TimesSection } from "./TimesSection";

export interface TaskDetailsProps {
  view: OfficeWorkView;
  row: OfficeWorkRow;
  goal?: OfficeGoal;
  onClose: () => void;
  onStep?: TaskStep;
}

export function TaskDetails({ view, row, goal, onClose, onStep }: TaskDetailsProps) {
  const { now } = view;
  const actions = useRowActions(row, goal);
  const plan = rowPlan(row, goal);
  const ended = row.state === "done" || row.state === "stopped";
  return (
    <>
      <PanelHeader view={view} row={row} now={now} onClose={onClose} onStep={onStep} />
      <div data-panel-body className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        <TaskHeading row={row} goal={goal} />
        <AskBox row={row} goal={goal} holding={goal ? holdingCount(row, liveRows(goal), now) : 0} />
        {ended && row.result && <PanelSection name="result" title={t("toolDetail.output")}><FoldedText text={row.result} /></PanelSection>}
        <PlanSection plan={plan} ended={ended || row.state === "failed"} />
        <RightNow row={row} plan={plan} now={now} />
        <RowsSection name="also-has" title="office.alsoHas" rows={alsoHas(row, view)} now={now} />
        {row.scope && <PanelSection name="scope" title={t("office.scope")}><FoldedText text={row.scope} /></PanelSection>}
        {row.doneWhen && <PanelSection name="done-when" title={t("office.doneWhen")}><FoldedText text={row.doneWhen} /></PanelSection>}
        <RelationSections row={row} goal={goal} now={now} />
        <ChecksSection row={row} />
        <HistorySection row={row} goal={goal} />
        <RevisionsSection row={row} goal={goal} now={now} />
        <TimesSection row={row} now={now} />
        <FilesSection files={row.files} />
      </div>
      <PanelFooter row={row} actions={actions} />
    </>
  );
}
