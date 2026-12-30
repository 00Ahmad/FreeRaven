import type { ReactNode } from "react";

import { t } from "@/lib/i18n";
import type { OfficeView } from "@/lib/office/views";
import { useStoreDispatch } from "@/state/store-select";
import { ProjectMapPage, TeamMapPage, WorkPage } from "../lazy-screens";
import { ToolPage, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import { UndoToast } from "../UndoToast";
import { useSettingsPlace } from "../settings/settings-place";
import { DepartmentMenu } from "./DepartmentMenu";
import { OfficeProvider, OfficeToolsHost } from "./office-context";
import { OfficeFindBar } from "./OfficeFindBar";
import { OfficeTabs } from "./OfficeTabs";
import { TaskPanel } from "./task-panel/TaskPanel";
import { useReviewToast } from "./use-review";

const PAGE: Record<OfficeView, () => ReactNode> = {
  "team-map": () => <TeamMapPage />,
  work: () => <WorkPage />,
  "project-map": () => <ProjectMapPage />,
};

/** The Team map, Work and the Project map: one header, one department choice and one task panel over the three pages. */
export function OfficeViews({ view }: { view: OfficeView }) {
  const dispatch = useStoreDispatch();
  const office = useSettingsPlace();
  const [toast, showToast] = useReviewToast();
  return (
    <OfficeProvider>
      <OfficeToolsHost>
        {(slot) => (
          <ToolPage label={office.name}>
            <ToolPageHeader backLabel={t("automations.back")} onBack={() => dispatch({ type: "showChat" })}>
              <DepartmentMenu />
              <OfficeTabs view={view} />
              <ToolPageActions>{slot}</ToolPageActions>
            </ToolPageHeader>
            <OfficeFindBar />
            <div className="relative flex min-h-0 flex-1">
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">{PAGE[view]()}</div>
              <TaskPanel />
            </div>
            <UndoToast toast={toast} onDone={() => showToast(null)} />
          </ToolPage>
        )}
      </OfficeToolsHost>
    </OfficeProvider>
  );
}
