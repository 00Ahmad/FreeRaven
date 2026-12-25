import { CircleStop } from "lucide-react";
import { useState } from "react";

import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { ConfirmDialog } from "../../ConfirmDialog";

export function StopTask({ row, stop, sent }: { row: OfficeWorkRow; stop: () => void; sent: boolean }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" data-stop-task disabled={sent} aria-label={t("office.stopTask")} title={t("office.stopTask")} onClick={() => setAsking(true)} className="ui-button shrink-0">
        <CircleStop size={14} aria-hidden="true" />{t("chat.stop")}
      </button>
      <ConfirmDialog open={asking} title={t("office.stopTask")} body={t("office.stopTaskBody", { name: row.botName })} confirmLabel={t("chat.stop")}
        onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); stop(); }} />
    </>
  );
}
