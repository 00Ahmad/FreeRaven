import { Check, FileText, Link2, TriangleAlert, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { showMapNotice } from "@/lib/office/map-notice";
import { officeLinkUrl } from "@/lib/office/office-link";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import { GoalMenu, useShownGoals } from "../office/GoalMenu";
import { OfficeTools, useOffice } from "../office/office-context";
import { RangeChoice } from "../office/RangeChoice";

const TOOL = "ui-button ui-button-sm h-8 shrink-0 touch:min-h-10";
const TOOL_LABEL = "whitespace-nowrap max-[1399px]:sr-only";

function Toggle({ name, Icon, label, on, onChange }: { name: string; Icon: LucideIcon; label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" data-map-toggle={name} aria-pressed={on} title={label} onClick={() => onChange(!on)}
      className={cn(TOOL, on && "border-accent/40 bg-accent/10 text-accent-text")}>
      <Icon size={14} aria-hidden="true" />
      <span className={TOOL_LABEL}>{label}</span>
    </button>
  );
}

function ShareLink() {
  const { department } = useOffice();
  const { picked } = useShownGoals();
  const label = t("office.copyLink");
  const share = async () => {
    const result = await copyText(officeLinkUrl({ department, goalId: picked?.id ?? null }));
    showMapNotice(t(result === "copied" ? "office.linkCopied" : "office.linkNotCopied"));
  };
  return (
    <button type="button" data-map-share title={label} onClick={() => void share()} className={TOOL}>
      <Link2 size={14} aria-hidden="true" />
      <span className={TOOL_LABEL}>{label}</span>
    </button>
  );
}

export function ProjectMapTools() {
  const { showFinished, showFiles, showBlocking } = useOfficeChoice();
  return (
    <OfficeTools>
      <Toggle name="blocking" Icon={TriangleAlert} label={t("office.showBlocking")} on={showBlocking} onChange={(on) => chooseOffice({ showBlocking: on })} />
      <Toggle name="finished" Icon={Check} label={t("office.showFinished")} on={showFinished} onChange={(on) => chooseOffice({ showFinished: on })} />
      <Toggle name="files" Icon={FileText} label={t("office.showFiles")} on={showFiles} onChange={(on) => chooseOffice({ showFiles: on })} />
      <RangeChoice compact />
      <GoalMenu />
      <ShareLink />
    </OfficeTools>
  );
}
