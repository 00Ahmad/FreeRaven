import type { ReactNode } from "react";
import { FileText, Layers, TriangleAlert } from "lucide-react";

import type { OfficeWorkRow } from "../../../shared/office-work";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { showMapNotice } from "@/lib/office/map-notice";
import { chooseOffice } from "@/lib/office/view-choice";
import { canRevealHostPath, revealBridge, revealHostPath, revealProblemText } from "@/lib/reveal-host-path";
import { alsoInLine, fileName, hiddenLine, stuckLine } from "./map-words";

const LINE = "flex h-5 min-w-0 items-center gap-1.5 text-[12px] leading-4";
const TOUCH_REACH = "relative touch:after:absolute touch:after:inset-x-0 touch:after:-inset-y-2.5 touch:after:content-['']";

/** The lines under a card; each is one NOTE_HEIGHT tall. */
export function NodeNotes({ lines, children }: { lines: number; children: ReactNode }) {
  return lines > 0 ? <div className="mt-1 flex flex-col px-3">{children}</div> : null;
}

export function StuckNote({ row, now }: { row: OfficeWorkRow; now: number }) {
  const text = stuckLine(row, now);
  return (
    <p data-map-stuck className={cn(LINE, "font-medium text-warning")}>
      <TriangleAlert size={14} aria-hidden="true" className="shrink-0" /><span className="truncate">{text}</span>
    </p>
  );
}

export function HiddenNote({ hidden }: { hidden: number }) {
  const text = hiddenLine(hidden);
  return text ? <p data-map-hidden title={text} className="line-clamp-2 h-10 min-w-0 text-[12px] leading-5 text-ink-tertiary [overflow-wrap:anywhere]">{text}</p> : null;
}

export function AlsoInNote({ names }: { names: readonly string[] }) {
  if (!names.length) return null;
  const text = alsoInLine(names);
  return (
    <p data-map-also-in title={text} className={cn(LINE, "text-ink-secondary")}>
      <Layers size={14} aria-hidden="true" className="shrink-0" /><span dir="auto" className="truncate">{text}</span>
    </p>
  );
}

async function openFile(row: OfficeWorkRow, file: string): Promise<void> {
  if (!revealBridge() || !canRevealHostPath(file)) {
    chooseOffice({ taskId: row.id });
    return;
  }
  const problem = revealProblemText(await revealHostPath(file));
  if (problem) showMapNotice(problem);
}

/** A task's files: each shows in its folder on the desktop, or opens the task's details where the full paths are. */
export function FileNotes({ row, files, more }: { row: OfficeWorkRow; files: readonly string[]; more: number }) {
  const reveals = revealBridge() !== undefined;
  if (!files.length && more <= 0) return null;
  return (
    <div data-map-files role="group" aria-label={t("office.files")} className="flex flex-col">
      {files.map((file, index) => {
        const action = reveals && canRevealHostPath(file) ? t("attach.showInFolder") : t("office.openDetails", { task: row.task });
        return (
          <button key={index} type="button" data-map-file={file} title={`${file}\n${action}`} onClick={(event) => { event.stopPropagation(); void openFile(row, file); }}
            className={cn(LINE, TOUCH_REACH, "w-full rounded text-start text-ink-secondary hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus")}>
            <FileText size={14} aria-hidden="true" className="shrink-0" /><span dir="ltr" className="truncate">{fileName(file)}</span>
          </button>
        );
      })}
      {more > 0 && <p className={cn(LINE, "text-ink-tertiary")}>{t("office.more", { count: more })}</p>}
    </div>
  );
}
