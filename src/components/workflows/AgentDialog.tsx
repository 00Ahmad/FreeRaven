import { useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import { t } from "@/lib/i18n";
import { Select } from "../Select";
import { useAgents } from "./use-agents";

export function AgentDialog({ title, confirm, named = false, initialAgentId = "", onConfirm, onClose }: {
  title: string;
  confirm: string;
  named?: boolean;
  initialAgentId?: string;
  onConfirm: (choice: { name: string; agentId: string }) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLFormElement>(null);
  useModalDialog(dialogRef, onClose);
  const agents = useAgents();
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState(initialAgentId || agents[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const titleId = useId();
  const chosen = agents.some((agent) => agent.id === agentId) ? agentId : agents[0]?.id ?? "";
  const ready = Boolean(chosen) && (!named || name.trim().length > 0) && !busy;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem("");
    try {
      await onConfirm({ name: name.trim(), agentId: chosen });
      onClose();
    } catch (cause) {
      setProblem(cause instanceof Error && cause.message ? cause.message : t("workflows.failed"));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="ui-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form ref={dialogRef} onSubmit={(event) => void submit(event)} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        data-workflow-dialog="" className="ui-modal animate-pop-in flex w-full max-w-[420px] flex-col gap-4 p-5 text-ink outline-none">
        <h2 id={titleId} className="text-[15px] font-semibold">{title}</h2>
        {named && (
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            {t("workflows.field.name")}
            <input autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder={t("workflows.field.namePlaceholder")}
              data-workflow-name-field="" className="rounded-lg border border-hairline/60 bg-app px-2.5 py-1.5 text-[14px] text-ink outline-none focus:border-accent" />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
          {t("workflows.field.agent")}
          {agents.length ? (
            <Select aria-label={t("workflows.field.agent")} value={chosen} onChange={(event) => setAgentId(event.target.value)}>
              {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </Select>
          ) : <span className="text-ink-tertiary">{t("workflows.noAgents")}</span>}
          <span className="text-[12px] text-ink-tertiary">{t("workflows.field.agentHint")}</span>
        </label>
        {problem && <p role="alert" className="text-[13px] text-danger">{problem}</p>}
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="ui-button ui-button-md">{t("common.cancel")}</button>
          <button type="submit" disabled={!ready} className="ui-button ui-button-md ui-button-primary">{confirm}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
