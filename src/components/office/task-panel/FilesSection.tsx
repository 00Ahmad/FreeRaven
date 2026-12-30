import { FileText } from "lucide-react";
import { useState } from "react";

import { t } from "@/lib/i18n";
import { canRevealHostPath, revealBridge, revealHostPath, revealProblemText } from "@/lib/reveal-host-path";
import { PanelSection } from "./PanelSection";

const ROW = "flex min-w-0 items-start gap-2 text-[13px] leading-[18px] text-ink-secondary";

/** The files a task changed; on the desktop each one with a full path shows in its folder. */
export function FilesSection({ files }: { files?: readonly string[] }) {
  const [problem, setProblem] = useState("");
  if (!files?.length) return null;
  const reveals = revealBridge() !== undefined;
  const show = async (file: string) => {
    setProblem("");
    setProblem(revealProblemText(await revealHostPath(file)));
  };
  return (
    <PanelSection name="files" title={t("office.files")}>
      <ul className="flex flex-col gap-1">
        {[...new Set(files)].map((file) => {
          const path = <><FileText size={14} aria-hidden="true" className="mt-0.5 shrink-0" /><span dir="ltr" className="min-w-0 break-all text-start">{file}</span></>;
          return (
            <li key={file}>
              {reveals && canRevealHostPath(file)
                ? <button type="button" data-panel-file={file} title={t("attach.showInFolder")} onClick={() => void show(file)}
                  className={`${ROW} -mx-1 w-[calc(100%+0.5rem)] rounded px-1 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus`}>{path}</button>
                : <span className={ROW}>{path}</span>}
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert" className="text-[12px] leading-4 text-danger">{problem}</p>}
    </PanelSection>
  );
}
