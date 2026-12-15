import { useState } from "react";

import { type Bot } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { t } from "@/lib/i18n";
import { ActivitySteps } from "./activity-pane/ActivitySteps";
import { ActivityTabs } from "./activity-pane/ActivityTabs";
import { InspectorLog } from "./activity-pane/InspectorLog";
import { isInspectorTab, shownTabs, tabForOpen, type ActivityTab } from "./activity-pane/activity-tabs";
import { BesideAside } from "./beside-pane/BesideAside";
import { BesidePaneHeader } from "./beside-pane/BesidePaneHeader";

export function ActivityPanel({ bot }: { bot: Bot }) {
  const dispatch = useStoreDispatch();
  const open = useStoreSelector((s) => ({ activity: s.activityOpen, inspector: s.inspectorOpen }), sameFields);
  const forkOpen = useStoreSelector((s) => Boolean(s.forkPanel));
  const [tab, setTab] = useState<ActivityTab>(() => tabForOpen(open, "activity"));
  const [opened, setOpened] = useState(open);
  if (opened.activity !== open.activity || opened.inspector !== open.inspector) {
    setOpened(open);
    if ((open.activity && !opened.activity) || (open.inspector && !opened.inspector)) setTab(tabForOpen(open, tab));
  }

  const inspector = isInspectorTab(tab);
  const choose = (next: ActivityTab) => {
    setTab(next);
    if (isInspectorTab(next) !== inspector) dispatch(isInspectorTab(next) ? { type: "toggleInspector", open: true } : { type: "toggleActivity", open: true });
  };
  const close = () => {
    dispatch({ type: "toggleActivity", open: false });
    dispatch({ type: "toggleInspector", open: false });
  };

  return (
    <BesideAside aria-label={inspector ? t("inspector.title") : t("activity.panel.aria", { name: bot.name })} data-activity-pane={tab}>
      <BesidePaneHeader title={inspector ? t("inspector.title") : t("activity.panel.title")}
        onClose={close} closeLabel={inspector ? t("inspector.close") : t("activity.panel.close")} />
      <ActivityTabs tabs={shownTabs(forkOpen)} tab={tab} onChoose={choose} />
      <div role="tabpanel" id={`activity-pane-panel-${tab}`} aria-labelledby={`activity-pane-tab-${tab}`} tabIndex={0}
        className="flex min-h-0 flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus">
        {inspector ? <InspectorLog key={bot.threadId} bot={bot} lens={tab} /> : <ActivitySteps bot={bot} />}
      </div>
    </BesideAside>
  );
}
