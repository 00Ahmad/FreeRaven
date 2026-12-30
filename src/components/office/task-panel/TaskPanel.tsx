import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import { t } from "@/lib/i18n";
import { findRow } from "@/lib/office/departments";
import { openDrafts } from "@/lib/office/task-details-drafts";
import { chooseOffice, useOfficeChoice } from "@/lib/office/view-choice";
import { useSidePanelLeave } from "../../bot-panel/side-panel";
import { useOffice } from "../office-context";
import { TaskDetails, type TaskDetailsProps } from "./TaskDetails";
import { usePanelEscape } from "./use-panel-escape";
import { usePanelFocus } from "./use-panel-focus";

export function TaskPanel() {
  const { view } = useOffice();
  const { taskId } = useOfficeChoice();
  const found = findRow(view, taskId);
  return view && found ? <OpenTaskPanel view={view} {...found} /> : null;
}

function OpenTaskPanel(props: Omit<TaskDetailsProps, "onClose" | "onStep">) {
  const panel = useRef<HTMLElement>(null);
  const rowId = props.row.id;
  const close = useCallback(() => chooseOffice({ taskId: null }), []);
  const stepped = useRef<"previous" | "next" | null>(null);
  const step = useCallback((which: "previous" | "next", to: string) => { stepped.current = which; chooseOffice({ taskId: to }); }, []);
  usePanelFocus(panel, rowId);
  useLayoutEffect(() => {
    const which = stepped.current;
    stepped.current = null;
    if (!which) return;
    const button = (side: string) => panel.current?.querySelector<HTMLButtonElement>(`[data-task-step="${side}"]:not(:disabled)`);
    (button(which) ?? button(which === "previous" ? "next" : "previous"))?.focus({ preventScroll: true });
  }, [rowId]);
  useSidePanelLeave(panel);
  usePanelEscape(close);
  useEffect(() => openDrafts(rowId), [rowId]);
  return (
    <aside ref={panel} tabIndex={-1} data-task-panel={rowId} aria-label={t("office.details")}
      className="animate-sheet-in md:animate-panel-beside-in motion-reduce:animate-none z-30 flex h-full w-(--side-panel-w) shrink-0 flex-col border-s-[0.5px] border-edge bg-app outline-none focus-visible:outline-none! [--side-panel-w:min(360px,100vw)] rtl:[--side-panel-toward:-1] max-[1100px]:absolute max-[1100px]:inset-y-0 max-[1100px]:end-0 max-[1100px]:max-w-full max-[1100px]:shadow-2xl">
      <TaskDetails key={rowId} {...props} onClose={close} onStep={step} />
    </aside>
  );
}
