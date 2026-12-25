import { useMemo } from "react";

import { t } from "@/lib/i18n";
import { mapFrames } from "@/lib/office/project-map-frames";
import { layoutProjectMap } from "@/lib/office/project-map-layout";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { useShownGoals } from "../office/GoalMenu";
import { useOffice } from "../office/office-context";
import { DepartmentEmpty, OfficeEmpty, WorkLoading } from "../work/WorkStates";
import { MapCanvas } from "./MapCanvas";
import { ProjectMapTools } from "./ProjectMapTools";

function ProjectMapBody() {
  const { view, error, summaries, department } = useOffice();
  const { showFinished, showFiles } = useOfficeChoice();
  const { shown, picked } = useShownGoals();
  const now = view?.now ?? 0;
  const map = useMemo(
    () => layoutProjectMap(mapFrames(shown, summaries, department), { showFinished, showFiles, now }),
    [shown, summaries, department, showFinished, showFiles, now],
  );
  if (!view) return error ? null : <div className="m-auto"><WorkLoading /></div>;
  if (!shown.length) return <div data-project-map-empty className="m-auto">{view.goals.length ? <DepartmentEmpty /> : <OfficeEmpty />}</div>;
  return <MapCanvas map={map} now={now} fitKey={JSON.stringify([department, picked?.id, showFinished, showFiles])} />;
}

export function ProjectMapPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">{t("office.projectMap")}</h1>
      <ProjectMapTools />
      <ProjectMapBody />
    </div>
  );
}
