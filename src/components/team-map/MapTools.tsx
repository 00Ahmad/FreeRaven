import type { ReactNode } from "react";
import { Box, Globe, History, Monitor, Network, Plus, Users, type LucideIcon } from "lucide-react";

import type { DepartmentReach } from "../../../shared/departments";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { REACH_LABEL } from "../InterDepartmentDialog";
import { OfficeTools } from "../office/office-context";
import { RangeChoice } from "../office/RangeChoice";

const TOOL = "ui-button ui-button-sm h-8 shrink-0";
const ON = "border-accent/40 bg-accent/10 text-accent-text";
const ToolLabel = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap max-[1399px]:sr-only">{children}</span>;

function AddItem({ Icon, label, onSelect }: { Icon: LucideIcon; label: string; onSelect: () => void }) {
  return <button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start text-[13px] leading-[18px] hover:bg-control" onClick={onSelect}><Icon size={16} aria-hidden="true" />{label}</button>;
}

function AddMenu({ onTeam, onCloudComputer, onLocalVm }: { onTeam: () => void; onCloudComputer: () => void; onLocalVm?: () => void }) {
  return (
    <details className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.removeAttribute("open"); }} onKeyDown={(event) => {
      if (event.key === "Escape") { event.currentTarget.removeAttribute("open"); event.currentTarget.querySelector("summary")?.focus(); }
    }}>
      <summary aria-label={t("canvas.addToMap")} title={t("canvas.addToMap")} className={cn(TOOL, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}><Plus size={14} aria-hidden="true" /><ToolLabel>{t("common.add")}</ToolLabel></summary>
      <div className="popover-surface absolute end-0 top-full z-40 mt-2 w-52 rounded-xl p-1.5" onClick={(event) => {
        const details = event.currentTarget.closest("details"); details?.querySelector("summary")?.focus(); details?.removeAttribute("open");
      }}>
        <AddItem Icon={Users} label={t("team.create")} onSelect={onTeam} />
        <AddItem Icon={Box} label={t("canvas.cloudComputer")} onSelect={onCloudComputer} />
        {onLocalVm && <AddItem Icon={Monitor} label={t("canvas.localVm")} onSelect={onLocalVm} />}
      </div>
    </details>
  );
}

export function MapTools({ pastChats, coordination, screens, desktops, add }: {
  pastChats: { shown: boolean; onChange: (shown: boolean) => void };
  /** `reach` once the person or the admin portal chose one. The rest are absent on a remote client. */
  coordination?: { reach?: DepartmentReach; onOpen: () => void };
  screens?: { shown: boolean; onChange: (shown: boolean) => void };
  desktops?: { open: boolean; onToggle: () => void };
  /** Absent for someone who may not add to the map. */
  add?: { onTeam: () => void; onCloudComputer: () => void; onLocalVm?: () => void };
}) {
  const coordinationLabel = coordination?.reach ? t("team.coordination.buttonChoice", { choice: t(REACH_LABEL[coordination.reach]) }) : t("team.coordination.button");
  return (
    <OfficeTools>
      <button type="button" data-past-chats aria-pressed={pastChats.shown} onClick={() => pastChats.onChange(!pastChats.shown)} title={t("canvas.pastChatsHint")} className={cn(TOOL, pastChats.shown && ON)}>
        <History size={14} aria-hidden="true" /><ToolLabel>{t("canvas.pastChats")}</ToolLabel>
      </button>
      {coordination && <button type="button" data-coordination-open onClick={coordination.onOpen} title={coordinationLabel} className={cn(TOOL, coordination.reach && ON)}>
        <Network size={14} aria-hidden="true" /><ToolLabel>{coordinationLabel}</ToolLabel>
      </button>}
      {screens && <button type="button" data-show-screens aria-pressed={screens.shown} onClick={() => screens.onChange(!screens.shown)} title={t("canvas.showComputersHint")} className={cn(TOOL, screens.shown && ON)}>
        <Globe size={14} aria-hidden="true" /><ToolLabel>{t("canvas.showComputers")}</ToolLabel>
      </button>}
      {desktops && <button type="button" data-team-map-desktops aria-expanded={desktops.open} onClick={desktops.onToggle} title={t("canvas.computers")} className={cn(TOOL, desktops.open && ON)}>
        <Monitor size={14} aria-hidden="true" /><ToolLabel>{t("canvas.computers")}</ToolLabel>
      </button>}
      <RangeChoice compact />
      {add && <AddMenu {...add} />}
    </OfficeTools>
  );
}
