import type { OfficeGoal, OfficeWorkRow } from "../../../shared/office-work";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { useOpenWork } from "../work/use-open-work";
import { useRowActions } from "./use-row-actions";

const OPEN_LABEL: Record<"password" | "sign-in" | "connect" | "review" | "question", LocaleKey> = {
  password: "office.answerInChat", "sign-in": "office.signIn", connect: "office.connect", review: "office.answerInChat", question: "office.answerInChat",
};
/** More choices than this read better in the details panel. */
const INLINE_OPTIONS = 3;

/** The buttons that settle what a row waits for: its choices, allow or deny, another try, or the way to its chat. */
export function AnswerButtons({ row, goal, allOptions = false }: { row: OfficeWorkRow; goal?: OfficeGoal; allOptions?: boolean }) {
  const { answer, tryAgain, sent, error } = useRowActions(row, goal);
  const open = useOpenWork();
  const { ask } = row;
  const button = (key: string, label: string, onClick: () => void, first = false) => (
    <button key={key} type="button" disabled={sent} onClick={(event) => { event.stopPropagation(); onClick(); }}
      className={first ? "ui-button ui-button-sm bg-ink/[0.1] font-medium" : "ui-button ui-button-sm"}>{label}</button>
  );
  const chat = (label: string) => button("open", label, () => open(ask ? { botId: row.botId, threadId: ask.threadId } : row), true);
  const buttons = (() => {
    if (row.state === "failed") return tryAgain ? [button("again", t("common.tryAgain"), tryAgain, true)] : [];
    if (row.state !== "needs-you") return [];
    if (!ask || !answer) return [chat(t(ask?.kind === "open" ? OPEN_LABEL[ask.why] : "office.answerInChat"))];
    if (ask.kind === "approval") return [button("allow", t("office.allow"), () => answer({ kind: "allow" }), true), button("deny", t("office.deny"), () => answer({ kind: "deny" }))];
    if (ask.kind === "question" && ask.options.length && (allOptions || ask.options.length <= INLINE_OPTIONS)) {
      return ask.options.map((option, index) => button(option, option, () => answer({ kind: "option", text: option }), index === 0));
    }
    return allOptions ? [] : [chat(t("office.answerInChat"))];
  })();
  if (!buttons.length && !error) return null;
  return (
    <div data-answer-buttons className="flex min-w-0 flex-wrap items-center gap-1.5">
      {buttons}
      {error && <p role="alert" className="w-full text-[12px] leading-4 text-danger">{error}</p>}
    </div>
  );
}
