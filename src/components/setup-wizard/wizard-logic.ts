import { t } from "@/lib/i18n";
import { CLI_LIBRARY, type CliManager } from "../../../shared/cli-library";
import { MCP_LIBRARY, type McpLibraryEntry } from "../../../shared/mcp-library";

/** The wizard's steps, in order. Every one can be skipped. */
export type WizardStepId = "name" | "ai" | "mcp" | "cli" | "review";
export const WIZARD_STEPS: readonly WizardStepId[] = ["name", "ai", "mcp", "cli", "review"];

export const OFFICE_NAME_LIMIT = 40;
/** The colours an office can have (electron/cloud-list.mjs CLOUD_SWATCHES). */
export const OFFICE_COLORS = ["blue", "green", "amber", "rose", "violet", "slate"] as const;
export type OfficeColor = (typeof OFFICE_COLORS)[number];
export const OFFICE_SUGGESTIONS: readonly string[] = ["Home office", "Studio", "Side project", "The lab", "Headquarters"];

export interface WizardChoices {
  /** What the office is called; empty keeps it as it is. */
  name: string;
  color: OfficeColor | null;
  /** The models to run on this computer, by what Ollama pulls (`llama3.2:3b`, `hf.co/org/repo`). */
  localModels: string[];
  mcp: string[];
  cli: string[];
  usageData: boolean;
}

export const initialChoices = (usageData = true): WizardChoices => ({ name: "", color: null, localModels: [], mcp: [], cli: [], usageData });

export const nextStep = (current: WizardStepId): WizardStepId | null => WIZARD_STEPS[WIZARD_STEPS.indexOf(current) + 1] ?? null;
export const previousStep = (current: WizardStepId): WizardStepId | null => WIZARD_STEPS[WIZARD_STEPS.indexOf(current) - 1] ?? null;

/** The name as it will be saved: one line, trimmed, at most OFFICE_NAME_LIMIT characters. */
export const cleanOfficeName = (value: string): string => Array.from(value.replace(/\s+/g, " ").trim()).slice(0, OFFICE_NAME_LIMIT).join("").trim();

/** The name the rail's "+" gives a new office until the wizard's name step names it (src/lib/places.ts placeholderOfficeName),
 * "New office" or "New office 2": the name step does not start from it, so it asks once and starts empty. */
export function isPlaceholderOfficeName(name: string): boolean {
  const base = t("rail.localPlaceholder").toLocaleLowerCase(), word = name.trim().toLocaleLowerCase();
  if (word === base) return true;
  if (!word.startsWith(`${base} `)) return false;
  return /^\d+$/.test(word.slice(base.length + 1));
}

/** Whether Continue is open. Nothing is ever required: skipping is always allowed. */
export function canContinue(_choices: WizardChoices, _step: WizardStepId): boolean {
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

/** What the Preparing screen has to do for these choices, in order: tools first, then servers, and the big model downloads last so nothing waits behind them. */
export function prepPlan(choices: WizardChoices, have: ReadonlySet<string> = new Set()): PrepItem[] {
  const items: PrepItem[] = [];
  for (const id of choices.cli) {
    const entry = CLI_LIBRARY.find((each) => each.id === id);
    if (!entry) continue;
    items.push({ key: `cli:${id}`, kind: "cli", id, label: entry.name, state: have.has(id) ? "done" : "waiting" });
  }
  for (const id of choices.mcp) {
    const entry = MCP_LIBRARY.find((each) => each.id === id);
    if (entry) items.push({ key: `mcp:${id}`, kind: "mcp", id, label: entry.name, state: "waiting" });
  }
  for (const id of choices.localModels) {
    const model = id.trim();
    if (model) items.push({ key: `model:${model}`, kind: "model", id: model, label: model.replace(/^hf\.co\//, ""), state: "waiting" });
  }
  return items;
}

/** Overall progress, 0 to 100: each finished or skipped item counts whole, the one in flight by its own percent. */
export function prepPercent(items: readonly PrepItem[], inFlight: ReadonlyMap<string, number | null> = new Map()): number {
  if (items.length === 0) return 100;
  const sum = items.reduce((total, item) => total + (item.state === "done" || item.state === "skipped" || item.state === "failed" ? 1 : item.state === "installing" ? (inFlight.get(item.key) ?? 0) / 100 : 0), 0);
  return Math.round((sum / items.length) * 100);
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
