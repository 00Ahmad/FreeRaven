import { useSyncExternalStore } from "react";
import { installCliTool, loadCliLibrary } from "@/lib/cli-library";
import { t } from "@/lib/i18n";
import { api } from "@/state/store";
import type { OllamaStatus } from "../../../shared/local-model";
import { pickManager } from "./wizard-logic";

/** Where one model download stands. `setup`: Ollama is being installed or started first. */
export interface Download { status: "setup" | "pulling" | "done" | "failed"; percent: number | null; error?: string }

const OLLAMA = "http://127.0.0.1:11434";
export const OLLAMA_WAIT_MS = 90_000;

const downloads = new Map<string, Download>();
const running = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, Download> = new Map();

function put(pull: string, next: Download | null) {
  if (next) downloads.set(pull, next); else downloads.delete(pull);
  snapshot = new Map(downloads);
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const downloadsNow = (): ReadonlyMap<string, Download> => snapshot;
/** Every download the wizard started, live (they keep going while the person moves between steps). */
export const useDownloads = (): ReadonlyMap<string, Download> => useSyncExternalStore(subscribe, downloadsNow, downloadsNow);

async function ollamaRuns(): Promise<boolean> {
  try {
    const answer = await api<{ status: OllamaStatus }>("/api/instances/ollama");
    return answer.status.state === "ready" || answer.status.state === "no-models";
  } catch { return false; }
}

/** Ollama installed (when it is not) and answering; throws a plain sentence when it never does. */
async function ensureOllama(): Promise<void> {
  if (await ollamaRuns()) return;
  let managers: Awaited<ReturnType<typeof loadCliLibrary>>["managers"] = [];
  try { managers = (await loadCliLibrary()).managers; } catch { /* the install reports its own problem */ }
  const installed = await installCliTool("ollama", pickManager("ollama", managers));
  if (!installed.ok) throw new Error(t("setupWizard.models.needsOllama"));
  const until = Date.now() + OLLAMA_WAIT_MS;
  while (Date.now() < until) {
    if (await ollamaRuns()) return;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(t("setupWizard.models.needsOllama"));
}

async function pull(model: string, progress: (percent: number | null) => void): Promise<void> {
  const res = await fetch(`${OLLAMA}/api/pull`, { method: "POST", body: JSON.stringify({ model, stream: true }) }).catch(() => null);
  if (!res?.ok || !res.body) throw new Error(t("setupWizard.models.pullFailed"));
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
      let row: { error?: string; total?: number; completed?: number };
      try { row = JSON.parse(line); } catch { continue; }
      if (row.error) throw new Error(row.error);
      if (row.total && row.completed !== undefined) progress(Math.min(100, Math.round((row.completed / row.total) * 100)));
    }
  }
}

/** Starts (or joins) the download of `model`; resolves when it ends, never rejects: the outcome is in `downloadsNow()`. */
export function startDownload(model: string): Promise<void> {
  const current = downloads.get(model);
  const existing = running.get(model);
  if (existing) return existing;
  if (current?.status === "done") return Promise.resolve();
  put(model, { status: "setup", percent: null });
  const job = (async () => {
    try {
      await ensureOllama();
      put(model, { status: "pulling", percent: 0 });
      await pull(model, (percent) => put(model, { status: "pulling", percent }));
      put(model, { status: "done", percent: 100 });
    } catch (cause) {
      put(model, { status: "failed", percent: null, error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      running.delete(model);
    }
  })();
  running.set(model, job);
  return job;
}

export function forgetDownload(model: string) { if (!running.has(model)) put(model, null); }
