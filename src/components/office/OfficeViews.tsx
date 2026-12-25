import type { ReactNode } from "react";

import { t } from "@/lib/i18n";
import type { OfficeView } from "@/lib/office/views";
import { useStoreDispatch } from "@/state/store-select";
import { ProjectMapPage, TeamMapPage, WorkPage } from "../lazy-screens";
import { ToolPage, ToolPageActions, ToolPageHeader } from "../ToolPageShell";
import { useSettingsPlace } from "../settings/settings-place";
import { DepartmentMenu } from "./DepartmentMenu";
import { OfficeProvider, OfficeToolsHost, useOffice } from "./office-context";
import { OfficeTabs } from "./OfficeTabs";
import { TaskPanel } from "./task-panel/TaskPanel";

const PAGE: Record<OfficeView, () => ReactNode> = {
  "team-map": () => <TeamMapPage />,
  work: () => <WorkPage />,
  "project-map": () => <ProjectMapPage />,
};

function WorkReadError() {
  const { error, refresh } = useOffice();
  if (!error) return null;
  return (
    <div role="alert" className="flex shrink-0 items-center justify-between gap-3 border-b border-danger/20 bg-danger/10 px-4 py-2 text-[13px] text-danger">
      <span className="min-w-0">{t("activity.panel.error", { message: error })}</span>
      <button type="button" onClick={refresh} className="ui-button ui-button-sm shrink-0">{t("common.tryAgain")}</button>
    </div>
  );
}

/** The Team map, Work and the Project map: one header, one department choice and one task panel over the three pages. */
export function OfficeViews({ view }: { view: OfficeView }) {
  const dispatch = useStoreDispatch();
  const office = useSettingsPlace();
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
            <WorkReadError />
            <div className="relative flex min-h-0 flex-1">
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">{PAGE[view]()}</div>
              <TaskPanel />
            </div>
          </ToolPage>
        )}
      </OfficeToolsHost>
    </OfficeProvider>
  );
}
