import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";

/** The map with no bots and no departments: one line, and for someone who may add bots, the way to make one. */
export function TeamMapEmpty({ canCreate }: { canCreate: boolean }) {
  const dispatch = useStoreDispatch();
  return (
    <div data-team-map-empty className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="max-w-[360px] text-[13px] leading-[18px] text-ink-secondary">{t("canvas.empty")}</p>
      {canCreate && <button type="button" data-team-map-create onClick={() => dispatch({ type: "newBot" })} className="ui-button ui-button-primary">{t("canvas.emptyAction")}</button>}
    </div>
  );
}
