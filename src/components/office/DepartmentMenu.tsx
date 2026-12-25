import { ChevronDown } from "lucide-react";

import { t } from "@/lib/i18n";
import { departmentsAsking, type DepartmentSummary } from "@/lib/office/departments";
import { chooseOffice } from "@/lib/office/view-choice";
import { teamMapBotCount } from "@/lib/team-map";
import { SidebarPopoverMenu, type SidebarMenuItem } from "../SidebarPopoverMenu";
import { useOffice } from "./office-context";
import { countOf } from "./office-words";

const WarningDot = () => <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-warning" />;

function countsLine(summaries: readonly DepartmentSummary[], openGoals: number): string {
  const bots = summaries.reduce((sum, each) => sum + each.bots, 0);
  return [teamMapBotCount(bots), countOf("openGoals", openGoals)].join(" · ");
}

export function DepartmentMenu() {
  const { summaries, department, view } = useOffice();
  const shown = summaries.find((each) => each.key === department);
  const asking = departmentsAsking(summaries, department);
  const openGoals = shown?.goals ?? view?.goals.filter((goal) => goal.finishedAt === undefined).length ?? 0;
  const counts = countsLine(shown ? [shown] : summaries, openGoals);
  const askingLine = asking.length === 1 ? t("office.department.needsYou", { name: asking[0]!.name }) : t("office.department.needsYouMany", { count: asking.length });
  const items: SidebarMenuItem[] = [
    ...summaries.map((each): SidebarMenuItem => ({
      key: `department:${each.key}`, label: each.name, checked: each.key === department, active: each.key === department,
      ...(each.needsYou > 0
        ? { trailing: <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-warning"><WarningDot />{countOf("needsYou", each.needsYou)}</span> }
        : each.goals > 0 ? { value: countOf("openGoals", each.goals) } : {}),
      onSelect: () => chooseOffice({ department: each.key }),
    })),
    { key: "all", label: t("office.department.all"), checked: department === null, active: department === null, separatorBefore: summaries.length > 0, onSelect: () => chooseOffice({ department: null }) },
  ];
  return (
    <SidebarPopoverMenu
      items={items}
      ariaLabel={t("office.department.pick")}
      triggerLabel={`${shown?.name ?? t("office.department.all")}, ${asking.length ? askingLine : counts}. ${t("office.department.pick")}`}
      triggerClassName="rounded-xl border border-hairline/50 text-start hover:bg-ink/[0.04] focus-visible:outline-2 focus-visible:outline-accent"
      renderTrigger={() => (
        <span data-department={department ?? "all"} className="flex max-w-[220px] flex-col px-3 py-1.5">
          <span className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold leading-5 text-ink">
            <span className="truncate">{shown?.name ?? t("office.department.all")}</span>
            <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
          </span>
          {asking.length
            ? <span data-department-asking className="flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-warning"><WarningDot /><span className="truncate">{askingLine}</span></span>
            : <span className="truncate text-[12px] leading-4 text-ink-secondary">{counts}</span>}
        </span>
      )}
    />
  );
}
