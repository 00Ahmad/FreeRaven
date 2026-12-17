import { CLI_LIBRARY, type CliManager } from "../../../shared/cli-library";
import { MCP_LIBRARY, type McpLibraryEntry } from "../../../shared/mcp-library";

/** The wizard's steps, in order. `name` and `usage` are the small extras; every step can be skipped. */
export type WizardStepId = "ai" | "login" | "mcp" | "cli" | "office";
export const WIZARD_STEPS: readonly WizardStepId[] = ["ai", "login", "mcp", "cli", "office"];

/** Which kind of AI the person wants: a subscription they sign in to, a model on this computer, or nothing yet. */
export type AiKind = "subscription" | "local" | "later";

export interface WizardChoices {
  ai: AiKind;
  /** The Ollama model to pull when `ai` is local. */
  model: string;
  mcp: string[];
  cli: string[];
  usageData: boolean;
}

export const DEFAULT_MODEL = "llama3.2";
export const LOCAL_MODELS: readonly { id: string; size: string }[] = [
  { id: "llama3.2", size: "2 GB" },
  { id: "qwen2.5:7b", size: "4.7 GB" },
  { id: "gemma2:2b", size: "1.6 GB" },
];


export const initialChoices = (usageData = true): WizardChoices => ({ ai: "later", model: DEFAULT_MODEL, mcp: [], cli: [], usageData });

/** The login step only exists for an AI that needs one; a skipped AI has nothing to sign in to. */
export function stepsFor(choices: Pick<WizardChoices, "ai">): WizardStepId[] {
  return WIZARD_STEPS.filter((id) => id !== "login" || choices.ai !== "later");
}

export function nextStep(choices: Pick<WizardChoices, "ai">, current: WizardStepId): WizardStepId | null {
  const steps = stepsFor(choices);
  const at = steps.indexOf(current);
  return at === -1 ? (steps[0] ?? null) : (steps[at + 1] ?? null);
}

export function previousStep(choices: Pick<WizardChoices, "ai">, current: WizardStepId): WizardStepId | null {
  const steps = stepsFor(choices);
  const at = steps.indexOf(current);
  return at > 0 ? steps[at - 1]! : null;
}

/** Whether Next is open. Nothing is ever required: skipping is always allowed, so only a half-typed local model blocks. */
export function canContinue(choices: WizardChoices, step: WizardStepId): boolean {
  if (step === "ai") return choices.ai !== "local" || choices.model.trim().length > 0;
  return true;
}

/** A catalog server can be set up with no typing: it needs no key and its address has no gap to fill. */
export function mcpIsOneClick(entry: McpLibraryEntry): boolean {
  return !entry.needs?.length && !/YOUR_|<[^>]+>|\$\{?[A-Z_]+/.test(entry.paste);
}

export const oneClickMcp = (): McpLibraryEntry[] => MCP_LIBRARY.filter(mcpIsOneClick);

export function toggle(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((each) => each !== id) : [...list, id];
}

export type PrepKind = "cli" | "mcp" | "model";
export type PrepState = "waiting" | "installing" | "done" | "failed" | "skipped";
export interface PrepItem { key: string; kind: PrepKind; id: string; label: string; state: PrepState; detail?: string }

/** What the Preparing screen has to do for these choices, in order: tools first (a local model needs Ollama), then servers, and the big model download last so nothing waits behind it. */
export function prepPlan(choices: WizardChoices, have: ReadonlySet<string> = new Set()): PrepItem[] {
  const items: PrepItem[] = [];
  const cli = [...choices.cli];
  if (choices.ai === "local" && !cli.includes("ollama")) cli.unshift("ollama");
  for (const id of cli) {
    const entry = CLI_LIBRARY.find((each) => each.id === id);
    if (!entry) continue;
    items.push({ key: `cli:${id}`, kind: "cli", id, label: entry.name, state: have.has(id) ? "done" : "waiting" });
  }
  for (const id of choices.mcp) {
    const entry = MCP_LIBRARY.find((each) => each.id === id);
    if (entry) items.push({ key: `mcp:${id}`, kind: "mcp", id, label: entry.name, state: "waiting" });
  }
  if (choices.ai === "local" && choices.model.trim()) items.push({ key: `model:${choices.model.trim()}`, kind: "model", id: choices.model.trim(), label: choices.model.trim(), state: "waiting" });
  return items;
}

export function setItem(items: readonly PrepItem[], key: string, state: PrepState, detail?: string): PrepItem[] {
  return items.map((item) => (item.key === key ? { ...item, state, detail } : item));
}

/** The screen is finished when nothing waits or installs; failed items stay for retry or skip, and never block opening the office. */
export const prepFinished = (items: readonly PrepItem[]): boolean => items.every((item) => item.state !== "waiting" && item.state !== "installing");
export const prepProblems = (items: readonly PrepItem[]): PrepItem[] => items.filter((item) => item.state === "failed");
export const prepNothing = (items: readonly PrepItem[]): boolean => items.length === 0;

/** The first manager this list offers for a tool that this computer has (the server picks when none is given). */
export function pickManager(id: string, managers: readonly CliManager[]): CliManager | undefined {
  const entry = CLI_LIBRARY.find((each) => each.id === id);
  return managers.find((manager) => entry?.install[manager]);
}

/** Whether a first-run office goes through the wizard: never onboarded, on this computer's own page, not hosted. */
export function wizardDue(input: { onboardedAt: string | null | undefined; hosted: boolean; remoteClient: boolean; localPage: boolean }): boolean {
  return !input.onboardedAt && !input.hosted && !input.remoteClient && input.localPage;
}
