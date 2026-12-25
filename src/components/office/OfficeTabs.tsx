import { ListTodo, UsersRound, Workflow, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { OFFICE_VIEWS, type OfficeView } from "@/lib/office/views";
import type { LocaleKey } from "@/locales";
import { useStoreDispatch } from "@/state/store-select";

const TAB: Record<OfficeView, { label: LocaleKey; Icon: LucideIcon }> = {
  "team-map": { label: "canvas.title", Icon: UsersRound },
  work: { label: "work.title", Icon: ListTodo },
  "project-map": { label: "office.projectMap", Icon: Workflow },
};

export function OfficeTabs({ view }: { view: OfficeView }) {
  const dispatch = useStoreDispatch();
  return (
    <nav aria-label={t("office.views")} className="flex shrink-0 rounded-xl bg-ink/[0.05] p-[3px]">
      {OFFICE_VIEWS.map((each) => {
        const { label, Icon } = TAB[each.view];
        const current = each.view === view;
        return (
          <button key={each.view} type="button" data-office-tab={each.view} aria-current={current ? "page" : undefined} title={t(label)} onClick={() => dispatch(each.action)}
            className={cn("flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent",
              current ? "bg-ink/[0.12] text-ink" : "text-ink-secondary hover:text-ink")}>
            <Icon size={15} aria-hidden="true" className="shrink-0" />
            <span className="max-xl:sr-only">{t(label)}</span>
          </button>
        );
      })}
    </nav>
  );
}
