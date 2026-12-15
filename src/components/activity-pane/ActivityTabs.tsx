import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import { capital } from "@/lib/automations";
import { ACTIVITY_TAB_LABEL, nextTabIndex, type ActivityTab } from "./activity-tabs";

const tabLabel = (tab: ActivityTab) => (activeLocale() === "en" ? t(ACTIVITY_TAB_LABEL[tab]) : capital(t(ACTIVITY_TAB_LABEL[tab])));

export function ActivityTabs({ tabs, tab, onChoose }: { tabs: readonly ActivityTab[]; tab: ActivityTab; onChoose: (tab: ActivityTab) => void }) {
  return (
    <div className="shrink-0 px-4 pb-3">
      <div role="tablist" aria-label={t("inspector.views")} className="flex rounded-lg bg-inset p-0.5" onKeyDown={(event) => {
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const next = nextTabIndex(event.key, buttons.indexOf(document.activeElement as HTMLButtonElement), buttons.length);
        if (next < 0) return;
        event.preventDefault();
        buttons[next].focus();
        buttons[next].click();
      }}>
        {tabs.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            id={`activity-pane-tab-${entry}`}
            aria-selected={tab === entry}
            aria-controls={`activity-pane-panel-${entry}`}
            tabIndex={tab === entry ? 0 : -1}
            onClick={() => onChoose(entry)}
            className={cn(
              "min-w-0 flex-1 truncate rounded-md px-2.5 py-1 text-[12px] font-medium",
              activeLocale() === "en" && "capitalize",
              tab === entry ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink",
            )}
          >
            {tabLabel(entry)}
          </button>
        ))}
      </div>
    </div>
  );
}
