import { t } from "@/lib/i18n";
import { useWorkflowsScreen, workflowsListPath, type WorkflowListItem } from "@/lib/workflows";
import { useStoreDispatch } from "@/state/store-select";
import { useLiveRead } from "../office/use-live-read";
import { TOOL_PAGE_TITLE, ToolPage, ToolPageHeader } from "../ToolPageShell";
import { RunView } from "./RunView";
import { WorkflowEditor } from "./WorkflowEditor";
import { WorkflowList } from "./WorkflowList";

function ListScreen() {
  const dispatch = useStoreDispatch();
  const live = useLiveRead<{ workflows: WorkflowListItem[] }>(workflowsListPath);
  return (
    <>
      <ToolPageHeader backLabel={t("automations.back")} onBack={() => dispatch({ type: "showChat" })}>
        <h1 className={TOOL_PAGE_TITLE}>{t("workflows.title")}</h1>
      </ToolPageHeader>
      <WorkflowList items={live.data?.workflows ?? null} failed={live.problem} retry={live.refresh} />
    </>
  );
}

export function WorkflowsPage() {
  const screen = useWorkflowsScreen();
  return (
    <ToolPage label={t("workflows.title")}>
      {screen.kind === "edit" ? <WorkflowEditor key={screen.id} id={screen.id} />
        : screen.kind === "run" ? <RunView key={screen.runId} id={screen.id} runId={screen.runId} />
          : <ListScreen />}
    </ToolPage>
  );
}
