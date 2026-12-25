import { ChevronDown, Flag } from "lucide-react";

import { intlLocale, t } from "@/lib/i18n";
import { goalsIn } from "@/lib/office/departments";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import { localizedRelativeTime } from "@/lib/relative-time";
import { SidebarPopoverMenu, type SidebarMenuItem } from "../SidebarPopoverMenu";
import { useOffice } from "./office-context";

/** The goal picked for this department while it is still listed; every goal otherwise. */
export function useShownGoals() {
  const { view, department } = useOffice();
  const { goalId } = useOfficeChoice();
  const goals = goalsIn(view, department);
  const picked = goals.find((goal) => goal.id === goalId);
  return { goals, picked, shown: picked ? [picked] : goals };
}

export function GoalMenu() {
  const { view } = useOffice();
  const { goals, picked } = useShownGoals();
  const items: SidebarMenuItem[] = [
    { key: "all", label: t("office.goal.all"), checked: !picked, active: !picked, onSelect: () => chooseOffice({ goalId: null }) },
    ...goals.map((goal, index): SidebarMenuItem => ({
      key: goal.id, label: goal.title, title: goal.title, checked: goal === picked, active: goal === picked, separatorBefore: index === 0,
      subtitle: [goal.lead.name, localizedRelativeTime(goal.startedAt, intlLocale(), view?.now)].join(" · "),
      onSelect: () => chooseOffice({ goalId: goal.id, taskId: null }),
    })),
  ];
  return (
    <SidebarPopoverMenu
      items={items}
      align="end"
      ariaLabel={t("office.goal.pick")}
      triggerLabel={`${picked?.title ?? t("office.goal.all")}. ${t("office.goal.pick")}`}
      triggerClassName="ui-button ui-button-sm"
      renderTrigger={() => (
        <span data-goal-menu className="flex min-w-0 max-w-[200px] items-center gap-1.5">
          <Flag size={14} aria-hidden="true" className="shrink-0" />
          <span className="truncate max-lg:sr-only">{picked?.title ?? t("office.goal.all")}</span>
          <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
        </span>
      )}
    />
  );
}
