import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleDashed, LoaderCircle, TriangleAlert } from "lucide-react";
import { SETUP_BODY, SETUP_BUTTON, SETUP_QUIET, SETUP_TITLE, SetupColumn } from "@/components/onboarding/setup-look";
import { draftBody, draftFromPaste } from "@/components/mcp-draft";
import { t } from "@/lib/i18n";
import { installCliTool, loadCliLibrary } from "@/lib/cli-library";
import { readMcpPaste } from "@/lib/mcp-paste";
import { api } from "@/state/store";
import { useStoreActions } from "@/state/store-select";
import { MCP_LIBRARY } from "../../../shared/mcp-library";
import { pickManager, prepFinished, prepProblems, prepPlan, setItem, type PrepItem, type WizardChoices } from "./wizard-logic";

const OLLAMA = "http://127.0.0.1:11434";

/** Pulls a model through Ollama's own API, reporting its progress; throws a plain sentence when Ollama is not there. */
async function pullModel(model: string, progress: (percent: number | null) => void): Promise<void> {
  const res = await fetch(`${OLLAMA}/api/pull`, { method: "POST", body: JSON.stringify({ model, stream: true }) }).catch(() => null);
  if (!res?.ok || !res.body) throw new Error(t("setupWizard.prep.pullNeedsOllama", { model }));
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const row = JSON.parse(line) as { error?: string; total?: number; completed?: number };
      if (row.error) throw new Error(row.error);
      if (row.total && row.completed !== undefined) progress(Math.round((row.completed / row.total) * 100));
    }
  }
}

async function addMcp(id: string): Promise<void> {
  const entry = MCP_LIBRARY.find((each) => each.id === id);
  const paste = entry ? readMcpPaste(entry.paste) : null;
  if (!entry || !paste?.ok || !paste.servers[0]) throw new Error(entry?.name ?? id);
  const draft = draftFromPaste(paste.servers[0]);
  const body = draftBody({ ...draft, name: entry.id }, undefined);
  if (!body.ok) throw new Error(entry.name);
  await api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: entry.id, ...body.body }) });
  await api(`/api/mcp/servers/${encodeURIComponent(entry.id)}`, { method: "PATCH", body: JSON.stringify({ enabled: true }) }).catch(() => {});
}

const message = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

/** After the wizard: does the downloading and installing for what was chosen, one item at a time, each with its own
 * status. Nothing here blocks the office: a failed item can be retried or skipped, and the office opens either way. */
export function PreparingScreen({ choices, onDone }: { choices: WizardChoices; onDone: () => void }) {
  const [items, setItems] = useState<PrepItem[] | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const live = useRef(true);
  const running = useRef(false);
  const actions = useStoreActions();
  const latest = useRef<PrepItem[]>([]);

  const update = useCallback((next: PrepItem[]) => { latest.current = next; if (live.current) setItems(next); }, []);
  const patch = useCallback((key: string, state: PrepItem["state"], detail?: string) => update(setItem(latest.current, key, state, detail)), [update]);

  const work = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    let managers: Awaited<ReturnType<typeof loadCliLibrary>>["managers"] = [];
    // The list shows at once; what the library scan finds installed already is marked done a moment later.
    if (latest.current.length === 0) update(prepPlan(choices));
    try {
      const library = await loadCliLibrary(true);
      managers = library.managers;
      const have = new Set(library.statuses.filter((status) => status.installed).map((status) => status.id));
      update(latest.current.map((item) => (item.kind === "cli" && item.state === "waiting" && have.has(item.id) ? { ...item, state: "done" as const } : item)));
    } catch {
      // Each install reports its own problem.
    }
    for (const item of latest.current) {
      if (!live.current) break;
      const now = latest.current.find((each) => each.key === item.key);
      if (now?.state !== "waiting") continue;
      patch(item.key, "installing");
      try {
        if (item.kind === "cli") {
          const answer = await installCliTool(item.id, pickManager(item.id, managers));
          if (!answer.ok) throw new Error(answer.error);
        } else if (item.kind === "model") {
          await pullModel(item.id, (value) => live.current && setPercent(value));
        } else {
          await addMcp(item.id);
        }
        patch(item.key, "done");
      } catch (cause) {
        patch(item.key, "failed", message(cause));
      }
    }
    running.current = false;
    void actions.refreshInstances();
  }, [choices, patch, update, actions]);

  useEffect(() => {
    live.current = true;
    void work();
    return () => { live.current = false; };
  }, [work]);

  const retry = (key: string) => { patch(key, "waiting"); void work(); };
  const finished = items !== null && prepFinished(items);
  const problems = items ? prepProblems(items) : [];
  return (
    <div data-setup-wizard="preparing" className="flex min-h-full w-full flex-col items-center justify-center px-6 py-12 text-center">
      <SetupColumn wide>
        <h1 className={SETUP_TITLE}>{t("setupWizard.prep.title")}</h1>
        <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.prep.body")}</p>
        <ul className="mt-6 flex w-full flex-col gap-2 text-left" aria-live="polite">
          {(items ?? []).map((item) => (
            <li key={item.key} data-prep-item={item.key} data-state={item.state} className="flex items-start gap-3 rounded-xl border border-hairline bg-control px-3 py-2.5">
              <span className="mt-0.5 shrink-0">
                {item.state === "done" ? <Check size={16} className="text-success" aria-hidden="true" />
                  : item.state === "installing" ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  : item.state === "failed" ? <TriangleAlert size={16} className="text-danger" aria-hidden="true" />
                  : <CircleDashed size={16} className="text-ink-tertiary" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">{item.label}<span className="ml-2 text-[12px] font-normal text-ink-tertiary">{t(`setupWizard.prep.kind.${item.kind}`)}</span></span>
                <span className="block text-[12px] leading-4 text-ink-secondary">
                  {item.state === "installing" && item.kind === "model" && percent !== null ? t("setupWizard.prep.pullPercent", { percent }) : t(`setupWizard.prep.${item.state}`)}
                  {item.state === "failed" && item.detail ? ` · ${item.detail}` : ""}
                </span>
              </span>
              {item.state === "failed" && <span className="flex shrink-0 gap-1">
                <button type="button" data-prep-retry={item.key} className={SETUP_QUIET} onClick={() => retry(item.key)}>{t("setupWizard.prep.retry")}</button>
                <button type="button" data-prep-skip={item.key} className={SETUP_QUIET} onClick={() => patch(item.key, "skipped")}>{t("setupWizard.prep.skip")}</button>
              </span>}
            </li>
          ))}
        </ul>
        {problems.length > 0 && finished && <p className="mt-3 text-[12px] text-ink-secondary">{t("setupWizard.prep.laterNote")}</p>}
        <div className="mt-6 w-full max-w-[320px]">
          <button type="button" data-prep-open="" disabled={!finished} className={SETUP_BUTTON} onClick={onDone}>
            {problems.length > 0 ? t("setupWizard.prep.openAnyway") : t("setupWizard.prep.open")}
          </button>
        </div>
      </SetupColumn>
    </div>
  );
}
