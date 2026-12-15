import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";
import { PlaceMark } from "../PlaceMark";
import { useSettingsPlace } from "../settings/settings-place";
import { TOOL_PAGE_TITLE, ToolPage, ToolPageHeader } from "../ToolPageShell";
import { useOfficeWork } from "./use-office-work";
import { useOpenWork } from "./use-open-work";
import { WorkGoal } from "./WorkGoal";

export function WorkPage() {
  const dispatch = useStoreDispatch();
  const office = useSettingsPlace();
  const { view, error, refresh } = useOfficeWork();
  const open = useOpenWork();
  return (
    <ToolPage label={t("work.title")}>
      <ToolPageHeader backLabel={t("automations.back")} onBack={() => dispatch({ type: "showChat" })}>
        <PlaceMark place={{ ...office, named: office.named ? (true as const) : undefined }} size={22} />
        <span data-office-name className={TOOL_PAGE_TITLE}>{office.name}</span>
        <h1 className="text-[13px] font-semibold text-ink-secondary">{t("work.title")}</h1>
      </ToolPageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-4 py-5">
          {error && (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-danger/25 px-3 py-2 text-[13px] text-danger">
              <span className="min-w-0">{t("activity.panel.error", { message: error })}</span>
              <button type="button" onClick={refresh} className="ui-button ui-button-sm shrink-0">{t("common.tryAgain")}</button>
            </div>
          )}
          {view && view.goals.length === 0 && <p data-work-empty className="px-2 py-6 text-center text-[13px] text-ink-secondary">{t("work.empty")}</p>}
          {view?.goals.map((goal) => <WorkGoal key={goal.id} goal={goal} now={view.now} onOpen={open} />)}
        </div>
      </div>
    </ToolPage>
  );
}
