import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleDashed, LoaderCircle, TriangleAlert } from "lucide-react";
import { draftBody, draftFromPaste } from "@/components/mcp-draft";
import { t } from "@/lib/i18n";
import { installCliTool, loadCliLibrary } from "@/lib/cli-library";
import { readMcpPaste } from "@/lib/mcp-paste";
import { api } from "@/state/store";
import { useStoreActions } from "@/state/store-select";
import { MCP_LIBRARY } from "../../../shared/mcp-library";
import { forgetDownload, startDownload, useDownloads, downloadsNow } from "./model-downloads";
import { pickManager, prepFinished, prepPercent, prepPlan, prepProblems, setItem, type PrepItem, type WizardChoices } from "./wizard-logic";
import { PillButton, ProgressRing, QuietButton, WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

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
  const live = useRef(true);
  const running = useRef(false);
  const actions = useStoreActions();
  const latest = useRef<PrepItem[]>([]);
  const downloads = useDownloads();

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
    // Models download beside the rest (Ollama and the network are the slow part): start them all now.
    const pulls = latest.current.filter((item) => item.kind === "model" && item.state === "waiting");
    for (const item of pulls) patch(item.key, "installing");
    const pulled = pulls.map((item) => startDownload(item.id).then(() => {
      const end = downloadsNow().get(item.id);
      if (!live.current) return;
      if (end?.status === "done") patch(item.key, "done"); else patch(item.key, "failed", end?.error ?? t("setupWizard.models.pullFailed"));
    }));
    for (const item of latest.current) {
      if (!live.current) break;
      if (item.kind === "model") continue;
      const now = latest.current.find((each) => each.key === item.key);
      if (now?.state !== "waiting") continue;
      patch(item.key, "installing");
      try {
        if (item.kind === "cli") {
          const answer = await installCliTool(item.id, pickManager(item.id, managers));
          if (!answer.ok) throw new Error(answer.error);
        } else {
          await addMcp(item.id);
        }
        patch(item.key, "done");
      } catch (cause) {
        patch(item.key, "failed", message(cause));
      }
    }
    await Promise.all(pulled);
    running.current = false;
    void actions.refreshInstances();
  }, [choices, patch, update, actions]);

  useEffect(() => {
    live.current = true;
    void work();
    return () => { live.current = false; };
  }, [work]);

  const retry = (item: PrepItem) => { if (item.kind === "model") forgetDownload(item.id); patch(item.key, "waiting"); running.current = false; void work(); };
  const percents = useMemo(() => new Map((items ?? []).filter((item) => item.kind === "model").map((item) => [item.key, downloads.get(item.id)?.percent ?? null] as const)), [items, downloads]);
  const finished = items !== null && prepFinished(items);
  const problems = items ? prepProblems(items) : [];
  const overall = items ? prepPercent(items, percents) : 0;
  const detail = (item: PrepItem): string => {
    if (item.state === "failed") return item.detail ? item.detail : t("setupWizard.prep.failed");
    if (item.state === "installing" && item.kind === "model") {
      const download = downloads.get(item.id);
      return download?.status === "setup" ? t("setupWizard.models.settingUp") : download?.percent != null && download.percent >= 100 ? t("setupWizard.prep.finishing") : download?.percent != null ? t("setupWizard.prep.pullPercent", { percent: download.percent }) : t(`setupWizard.prep.${item.state}`);
    }
    return t(`setupWizard.prep.${item.state}`);
  };
  return (
    <div data-setup-wizard="preparing" className="wiz-in flex min-h-screen w-full flex-col items-center justify-center bg-app px-6 py-12 text-center text-ink">
      <div className="flex w-full max-w-[520px] flex-col items-center">
        <ProgressRing value={finished ? 100 : items ? overall : null}>
          {finished && problems.length === 0 ? <Check size={44} strokeWidth={2.5} className="wiz-pop text-success" aria-hidden="true" /> : <span className="text-[28px] font-semibold tabular-nums tracking-[-0.02em]">{finished ? <TriangleAlert size={40} className="text-warning" aria-hidden="true" /> : `${overall}%`}</span>}
        </ProgressRing>
        <h1 className={`${WIZ_TITLE} mt-8`}>{finished ? (problems.length ? t("setupWizard.prep.titleProblems") : t("setupWizard.prep.titleDone")) : t("setupWizard.prep.title")}</h1>
        <p className={WIZ_SUB}>{finished ? (problems.length ? t("setupWizard.prep.laterNote") : t("setupWizard.prep.bodyDone")) : t("setupWizard.prep.body")}</p>
        <ul className="mt-8 flex max-h-[34vh] w-full flex-col gap-2 overflow-y-auto px-0.5 py-0.5 text-left" aria-live="polite">
          {(items ?? []).map((item) => {
            const percent = item.kind === "model" && item.state === "installing" ? downloads.get(item.id)?.percent ?? null : null;
            return (
              <li key={item.key} data-prep-item={item.key} data-state={item.state} className="flex items-center gap-3 rounded-[16px] border border-hairline bg-control px-4 py-3">
                <span className="flex size-6 shrink-0 items-center justify-center">
                  {item.state === "done" ? <Check size={18} strokeWidth={2.5} className="wiz-pop text-success" aria-hidden="true" />
                    : item.state === "installing" ? <LoaderCircle size={18} className="animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
                    : item.state === "failed" ? <TriangleAlert size={18} className="text-danger" aria-hidden="true" />
                    : item.state === "skipped" ? <span className="h-0.5 w-3 rounded bg-ink/30" aria-hidden="true" />
                    : <CircleDashed size={18} className="text-ink-tertiary" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-ink">{item.label}<span className="ml-2 text-[12px] font-normal text-ink-tertiary">{t(`setupWizard.prep.kind.${item.kind}`)}</span></span>
                  <span className={`block text-[12px] leading-[16px] ${item.state === "failed" ? "text-danger" : "text-ink-tertiary"}`}>{detail(item)}</span>
                  {percent !== null && (
                    <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-ink/10"><span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(3, percent)}%` }} /></span>
                  )}
                </span>
                {item.state === "failed" && <span className="flex shrink-0 gap-1">
                  <QuietButton data-prep-retry={item.key} onClick={() => retry(item)}>{t("setupWizard.prep.retry")}</QuietButton>
                  <QuietButton data-prep-skip={item.key} onClick={() => patch(item.key, "skipped")}>{t("setupWizard.prep.skip")}</QuietButton>
                </span>}
              </li>
            );
          })}
        </ul>
        <div className="mt-8 flex flex-col items-center gap-2">
          <PillButton data-prep-open="" disabled={!finished} onClick={onDone}>{problems.length > 0 ? t("setupWizard.prep.openAnyway") : t("setupWizard.prep.open")}</PillButton>
        </div>
      </div>
    </div>
  );
}
