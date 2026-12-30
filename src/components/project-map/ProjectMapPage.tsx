import { useMemo } from "react";

import { t } from "@/lib/i18n";
import { clearMapNotice, useMapNotice } from "@/lib/office/map-notice";
import { singlesIn } from "@/lib/office/departments";
import { mapFrames } from "@/lib/office/project-map-frames";
import { needingAttention } from "@/lib/office/project-map-rows";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { NoticeToast } from "../NoticeCard";
import { useShownGoals } from "../office/GoalMenu";
import { LiveReadNotice } from "../office/LiveReadNotice";
import { useOffice } from "../office/office-context";
import { DepartmentEmpty, OfficeEmpty, WorkLoading } from "../work/WorkStates";
import { MapCanvas } from "./MapCanvas";
import { OlderGoals } from "./MapStates";
import { ProjectMapTools } from "./ProjectMapTools";

function ProjectMapBody() {
  const { view, now, live, summaries, department } = useOffice();
  const { showFinished, showFiles, showBlocking } = useOfficeChoice();
  const { shown, picked } = useShownGoals();
  const singles = useMemo(() => picked ? [] : singlesIn(view, department), [picked, view, department]);
  const frames = useMemo(() => mapFrames(shown, summaries, department, singles), [shown, summaries, department, singles]);
  const attentionKey = needingAttention(shown, now).join("\n");
  const options = useMemo(
    () => ({ showFinished, showFiles, showBlocking, attention: new Set(attentionKey ? attentionKey.split("\n") : []) }),
    [showFinished, showFiles, showBlocking, attentionKey],
  );
  if (!view) return live.stale ? null : <div className="m-auto"><WorkLoading /></div>;
  const older = picked ? 0 : view.moreGoals ?? 0;
  if (!frames.length) {
    const empty = view.goals.length || view.singles?.length ? <DepartmentEmpty /> : older ? null : <OfficeEmpty />;
    return <div data-project-map-empty className="m-auto flex flex-col items-center gap-2">{empty}<OlderGoals count={older} className="justify-center" /></div>;
  }
  return <MapCanvas frames={frames} options={options} now={now} department={department} note={<OlderGoals count={older} />}
    fitKey={JSON.stringify([department, picked?.id, showFinished, showFiles, showBlocking])} />;
}

export function ProjectMapPage() {
  const { live } = useOffice();
  const notice = useMapNotice();
  return (
    <div data-live-stale={live.stale || undefined} className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">{t("office.projectMap")}</h1>
      <ProjectMapTools />
      <LiveReadNotice reads={[live]} />
      <ProjectMapBody />
      {notice && <NoticeToast text={notice} onDone={clearMapNotice} />}
    </div>
  );
}
