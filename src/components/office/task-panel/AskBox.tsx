import { useState } from "react";

import type { OfficeGoal, OfficeWorkRow } from "../../../../shared/office-work";
import { t } from "@/lib/i18n";
import { answerAction } from "@/lib/office/answer";
import { takesTypedAnswer } from "@/lib/office/task-details";
import { AnswerButtons } from "../AnswerButtons";
import { DraftField } from "./DraftField";
import { HoldingLine } from "./HoldingLine";
import { useDraft } from "./use-draft";

function TypedAnswer({ row, onSent, onFailed }: { row: OfficeWorkRow; onSent: () => void; onFailed: () => void }) {
  const draft = useDraft(row.id, "answer", (text) => row.ask && answerAction(row.ask, row, { kind: "typed", text }), onFailed);
  const send = () => {
    const sent = draft.send();
    if (sent) onSent();
    return sent;
  };
  return <DraftField name="answer" draft={{ ...draft, send }} label={t("office.typeAnswer")} />;
}

export function AskBox({ row, goal, holding }: { row: OfficeWorkRow; goal?: OfficeGoal; holding: number }) {
  const asked = `${row.state}:${row.ask && "requestId" in row.ask ? row.ask.requestId : row.ask?.text ?? ""}:${row.lastActivityAt ?? ""}`;
  const [answered, setAnswered] = useState<string | null>(null);
  if (row.state !== "needs-you" && row.state !== "failed") return null;
  const text = row.state === "needs-you" ? row.ask?.text ?? row.question : row.result;
  return (
    <div data-ask-box className="flex flex-col gap-2 rounded-xl bg-ink/[0.05] p-3">
      {text && <p dir="auto" className="whitespace-pre-wrap break-words text-[13px] font-medium leading-[18px] text-ink">{text}</p>}
      <HoldingLine count={holding} />
      <fieldset disabled={answered === asked} className="flex min-w-0 flex-col gap-2">
        <AnswerButtons row={row} goal={goal} allOptions />
        {takesTypedAnswer(row) && <TypedAnswer row={row} onSent={() => setAnswered(asked)} onFailed={() => setAnswered(null)} />}
      </fieldset>
    </div>
  );
}
