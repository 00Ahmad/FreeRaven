import { FileText } from "lucide-react";

import { t } from "@/lib/i18n";
import { PanelSection } from "./PanelSection";

export function FilesSection({ files }: { files?: readonly string[] }) {
  if (!files?.length) return null;
  return (
    <PanelSection name="files" title={t("office.files")}>
      <ul className="flex flex-col gap-1">
        {[...new Set(files)].map((file) => (
          <li key={file} className="flex min-w-0 items-start gap-2 text-[13px] leading-[18px] text-ink-secondary">
            <FileText size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span dir="ltr" className="min-w-0 break-all">{file}</span>
          </li>
        ))}
      </ul>
    </PanelSection>
  );
}
