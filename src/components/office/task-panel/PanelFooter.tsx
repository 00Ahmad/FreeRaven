import type { OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { messageAction } from "@/lib/office/row-actions";
import type { RowActions } from "../use-row-actions";
import { DraftField } from "./DraftField";
import { ReviewActions, reviewable } from "./ReviewActions";
import { StopTask } from "./StopTask";
import { useDraft } from "./use-draft";

function MessageBox({ row }: { row: OfficeWorkRow }) {
  const draft = useDraft(row.id, "message", (text) => messageAction(row, text));
  return <DraftField name="message" draft={draft} label={t("office.message", { name: row.botName })} />;
}

export function PanelFooter({ row, actions }: { row: OfficeWorkRow; actions: RowActions }) {
  const review = reviewable(row);
  if (!review && !actions.writable && !actions.stop && !actions.error) return null;
  return (
    <footer className="flex shrink-0 flex-col gap-1.5 border-t border-hairline/35 px-4 py-3">
      {review && <ReviewActions row={row} />}
      {actions.error && <p role="alert" className="text-[12px] leading-4 text-danger">{actions.error}</p>}
      <div className="flex items-start gap-2">
        {actions.writable && <MessageBox row={row} />}
        {actions.stop && <StopTask row={row} stop={actions.stop} sent={actions.sent} />}
      </div>
    </footer>
  );
}
