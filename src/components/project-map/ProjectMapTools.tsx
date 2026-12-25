import { Check, FileText, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import { GoalMenu } from "../office/GoalMenu";
import { OfficeTools } from "../office/office-context";

function Toggle({ name, Icon, label, on, onChange }: { name: string; Icon: LucideIcon; label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" data-map-toggle={name} aria-pressed={on} title={label} onClick={() => onChange(!on)}
      className={cn("ui-button ui-button-sm h-8 shrink-0", on && "border-accent/40 bg-accent/10 text-accent-text")}>
      <Icon size={14} aria-hidden="true" />
      <span className="whitespace-nowrap max-[1399px]:sr-only">{label}</span>
    </button>
  );
}

export function ProjectMapTools() {
  const { showFinished, showFiles } = useOfficeChoice();
  return (
    <OfficeTools>
      <Toggle name="finished" Icon={Check} label={t("office.showFinished")} on={showFinished} onChange={(on) => chooseOffice({ showFinished: on })} />
      <Toggle name="files" Icon={FileText} label={t("office.showFiles")} on={showFiles} onChange={(on) => chooseOffice({ showFiles: on })} />
      <GoalMenu />
    </OfficeTools>
  );
}
