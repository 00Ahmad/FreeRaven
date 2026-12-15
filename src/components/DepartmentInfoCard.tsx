import { ArrowDown, ArrowUp, BookOpen, Brain, ChevronRight, Settings2, LayoutTemplate, MessagesSquare, SlidersHorizontal, SquarePen, Trash2, UserPlus, Users, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStoreSelector } from "@/state/store-select";
import { MarkDepartmentRead, PauseDepartment, type DepartmentActions } from "./SidebarTeamMenu";

const ROW = "flex h-11 w-full min-w-0 items-center gap-3 px-3.5 text-start text-[14px] text-ink hover:bg-ink/[0.04] disabled:opacity-60 [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-ink-secondary";
const GROUP = "flex flex-col divide-y divide-hairline/40 overflow-hidden rounded-xl border border-hairline/40 bg-card empty:hidden";

function Row({ icon, label, onClick, mark, danger }: { icon: ReactNode; label: string; onClick: () => void; mark: string; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} {...{ [mark]: "" }} className={cn(ROW, danger && "text-danger [&>svg:first-child]:text-danger")}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {!danger && <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-ink-tertiary rtl:-scale-x-100" />}
    </button>
  );
}

/** One department's card: every item of the department menu, grouped, opened from its sidebar heading. */
export function DepartmentInfoCard({ name, section = name, actions, onClose }: { name: string; section?: string; actions: DepartmentActions; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  const botCount = useStoreSelector((state) => state.bots.filter((bot) => !bot.hidden && (bot.section?.trim() ?? "") === section).length);
  const { department, onRead, onGroupChat, onAddBots, addBotsLabel, onManagePeople, onRename, onShare, onDelete, onSetForAll, onDefaults, onInstructions, onMemory, onMoveUp, onMoveDown } = actions;
  const done = onRead ?? (() => {});
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="department-info-title" data-department-info={section}
        className="flex max-h-full w-full max-w-[400px] flex-col gap-4 overflow-y-auto rounded-2xl border border-hairline/50 bg-panel p-5 text-ink shadow-2xl outline-none">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[18px] font-semibold text-accent-text">
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="department-info-title" className="truncate text-[17px] font-semibold">{name}</h2>
            <p className="text-[13px] text-ink-secondary">{botCount === 1 ? t("canvas.botCountOne") : t("canvas.botCount", { count: botCount })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] hover:text-ink">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <div className={GROUP}>
          {onManagePeople && <Row icon={<UserPlus size={16} />} label={t("team.people.menu")} onClick={onManagePeople} mark="data-team-people" />}
        </div>
        <div className={GROUP}>
          {onAddBots && <Row icon={<Users size={16} />} label={addBotsLabel ?? t("team.addBots")} onClick={onAddBots} mark="data-team-bots" />}
          {onSetForAll && <Row icon={<SlidersHorizontal size={16} />} label={t("teamSettings.menu")} onClick={onSetForAll} mark="data-team-settings" />}
          {onDefaults && <Row icon={<Settings2 size={16} />} label={t("team.defaults.menu")} onClick={onDefaults} mark="data-team-defaults" />}
          {onInstructions && <Row icon={<BookOpen size={16} />} label={t("team.instructions")} onClick={onInstructions} mark="data-team-instructions" />}
          {onMemory && <Row icon={<Brain size={16} />} label={t("team.memory")} onClick={onMemory} mark="data-team-memory" />}
          {department !== undefined && <PauseDepartment name={department} className={ROW} onDone={done} inMenu={false} />}
        </div>
        <div className={GROUP}>
          {onGroupChat && <Row icon={<MessagesSquare size={16} />} label={t("sidebar.newChannel.title")} onClick={onGroupChat} mark="data-team-group-chat" />}
          {onShare && <Row icon={<LayoutTemplate size={16} />} label={t("team.saveAsTemplate")} onClick={onShare} mark="data-team-save-template" />}
          {onRename && <Row icon={<SquarePen size={16} />} label={t("team.rename")} onClick={onRename} mark="data-team-rename" />}
          {department !== undefined && <MarkDepartmentRead name={department} className={ROW} onDone={done} inMenu={false} />}
          {onMoveUp && <Row icon={<ArrowUp size={16} />} label={t("team.moveUp")} onClick={onMoveUp} mark="data-team-move-up" />}
          {onMoveDown && <Row icon={<ArrowDown size={16} />} label={t("team.moveDown")} onClick={onMoveDown} mark="data-team-move-down" />}
        </div>
        {onDelete && (
          <div className={GROUP}>
            <Row icon={<Trash2 size={16} />} label={t("team.delete")} onClick={onDelete} mark="data-team-delete" danger />
          </div>
        )}
      </div>
    </div>
  );
}
