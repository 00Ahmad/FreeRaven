import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Cpu, KeyRound, Search, Clock } from "lucide-react";
import { aiReadyForChat, FirstAiScreen } from "@/components/onboarding/FirstAiScreen";
import { OllamaStatusLine } from "@/components/OllamaStatusLine";
import { StepDots, type StepDot } from "@/components/onboarding/StepDots";
import { SETUP_BODY, SETUP_BUTTON, SETUP_QUIET, SETUP_SECONDARY, SETUP_TITLE, SetupColumn } from "@/components/onboarding/setup-look";
import { PRIVACY_DOCS_URL } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { loadCliLibrary, type CliLibraryState } from "@/lib/cli-library";
import { t } from "@/lib/i18n";
import { api } from "@/state/store";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { CLI_LIBRARY } from "../../../shared/cli-library";
import type { OllamaProblem, OllamaStatus } from "../../../shared/local-model";
import {
  LOCAL_MODELS, canContinue, initialChoices, nextStep, oneClickMcp, previousStep, stepsFor, toggle,
  type AiKind, type WizardChoices, type WizardStepId,
} from "./wizard-logic";
import { PreparingScreen } from "./PreparingScreen";

const CARD = "flex w-full items-start gap-3 rounded-2xl border bg-control px-4 py-3 text-left transition-colors hover:bg-raised-hover motion-reduce:transition-none";

function Choice({ icon, title, hint, on, onClick, id }: { icon: ReactNode; title: string; hint: string; on: boolean; onClick: () => void; id: string }) {
  return (
    <button type="button" data-choice={id} aria-pressed={on} className={cn(CARD, on ? "border-accent" : "border-hairline")} onClick={onClick}>
      <span className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">{title}</span><span className="block text-[13px] leading-[18px] text-ink-secondary">{hint}</span></span>
      {on && <Check size={16} className="mt-1 shrink-0 text-success" aria-hidden="true" />}
    </button>
  );
}

function AiStep({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const pick = (ai: AiKind) => set({ ai });
  return (
    <>
      <h1 className={SETUP_TITLE}>{t("setupWizard.ai.title")}</h1>
      <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.ai.body")}</p>
      <div className="mt-6 flex w-full flex-col gap-3 text-left">
        <Choice id="subscription" icon={<KeyRound size={20} />} title={t("setupWizard.ai.subscription")} hint={t("setupWizard.ai.subscriptionHint")} on={choices.ai === "subscription"} onClick={() => pick("subscription")} />
        <Choice id="local" icon={<Cpu size={20} />} title={t("setupWizard.ai.local")} hint={t("setupWizard.ai.localHint")} on={choices.ai === "local"} onClick={() => pick("local")} />
        <Choice id="later" icon={<Clock size={20} />} title={t("setupWizard.ai.later")} hint={t("setupWizard.ai.laterHint")} on={choices.ai === "later"} onClick={() => pick("later")} />
      </div>
      {choices.ai === "local" && (
        <fieldset className="mt-4 w-full text-left">
          <legend className="mb-1 text-[13px] text-ink-secondary">{t("setupWizard.ai.model")}</legend>
          <div className="flex flex-wrap gap-2">
            {LOCAL_MODELS.map((model) => (
              <button key={model.id} type="button" data-model={model.id} aria-pressed={choices.model === model.id} onClick={() => set({ model: model.id })}
                className={cn("rounded-full border px-3 py-1 text-[13px]", choices.model === model.id ? "border-accent bg-raised text-ink" : "border-hairline text-ink-secondary")}>
                {model.id} <span className="text-ink-tertiary">· {model.size}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}

function LoginStep({ choices, next }: { choices: WizardChoices; next: () => void }) {
  const instances = useStoreSelector((s) => s.instances, sameFields);
  const ready = instances.find(aiReadyForChat);
  const [ollama, setOllama] = useState<(OllamaProblem & { models?: OllamaStatus["models"] }) | null | "checking">("checking");
  useEffect(() => {
    if (choices.ai !== "local") return;
    let live = true;
    api<{ status: OllamaProblem & { models?: OllamaStatus["models"] } }>("/api/instances/ollama").then((answer) => live && setOllama(answer.status), () => live && setOllama(null));
    return () => { live = false; };
  }, [choices.ai]);
  if (choices.ai === "local") {
    return (
      <>
        <h1 className={SETUP_TITLE}>{t("setupWizard.login.localTitle")}</h1>
        <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.login.localBody", { model: choices.model })}</p>
        <div className="mt-4 w-full text-left">
          <p className="mb-1 text-[12px] text-ink-tertiary">{ollama === "checking" ? t("setupWizard.login.checking") : t("setupWizard.login.localNow")}</p>
          {ollama && ollama !== "checking" && <OllamaStatusLine status={ollama} />}
        </div>
      </>
    );
  }
  if (ready) {
    return (
      <>
        <Check size={28} className="text-success" aria-hidden="true" />
        <h1 data-login-connected="" className={`${SETUP_TITLE} mt-3`}>{t("setupWizard.login.connected", { name: ready.displayName })}</h1>
        <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.login.connectedBody")}</p>
      </>
    );
  }
  return <FirstAiScreen onConnected={() => {}} onLater={next} usageData={null} onUsageData={() => {}} />;
}

function PickList<T extends { id: string; name: string; description: string }>({ items, picked, onToggle, search, hint, empty }: {
  items: readonly T[]; picked: readonly string[]; onToggle: (id: string) => void; search: string; hint?: (item: T) => ReactNode; empty: string;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => words.every((word) => `${item.name} ${item.description} ${item.id}`.toLowerCase().includes(word)));
  }, [items, query]);
  return (
    <div className="mt-4 w-full text-left">
      <label className="flex items-center gap-2 rounded-lg border border-hairline/60 bg-raised px-3 py-2 focus-within:border-accent">
        <Search size={14} className="shrink-0 text-ink-secondary" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={search} placeholder={search} className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-secondary" />
      </label>
      {shown.length === 0 ? <p className="mt-3 text-[13px] text-ink-secondary">{empty}</p> : (
        <ul className="mt-3 grid max-h-[300px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {shown.map((item) => {
            const on = picked.includes(item.id);
            return (
              <li key={item.id}>
                <button type="button" data-pick={item.id} aria-pressed={on} onClick={() => onToggle(item.id)}
                  className={cn("flex h-full w-full flex-col rounded-xl border bg-raised/40 p-3 text-left hover:bg-raised-hover", on ? "border-accent" : "border-hairline/50")}>
                  <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-ink">{item.name}{on && <Check size={14} className="text-success" aria-hidden="true" />}</span>
                  <span className="mt-1 text-[12px] leading-relaxed text-ink-secondary">{item.description}</span>
                  {hint?.(item)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function McpStep({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const items = useMemo(() => oneClickMcp(), []);
  return (
    <>
      <h1 className={SETUP_TITLE}>{t("setupWizard.mcp.title")}</h1>
      <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.mcp.body")}</p>
      <PickList items={items} picked={choices.mcp} onToggle={(id) => set({ mcp: toggle(choices.mcp, id) })} search={t("setupWizard.mcp.search")} empty={t("mcpLibrary.none")} />
      {choices.mcp.length > 0 && <p className="mt-2 text-[12px] text-ink-secondary">{t("setupWizard.mcp.picked", { count: choices.mcp.length })}</p>}
    </>
  );
}

function CliStep({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const [library, setLibrary] = useState<CliLibraryState | null | "loading">("loading");
  useEffect(() => {
    let live = true;
    loadCliLibrary().then((state) => live && setLibrary(state), () => live && setLibrary(null));
    return () => { live = false; };
  }, []);
  const items = useMemo(() => {
    const managers = library && library !== "loading" ? library.managers : [];
    // With no list from the server, offer everything; the install itself says what it cannot do.
    return CLI_LIBRARY.filter((entry) => !managers.length || managers.some((manager) => entry.install[manager]));
  }, [library]);
  const have = new Set(library && library !== "loading" ? library.statuses.filter((status) => status.installed).map((status) => status.id) : []);
  return (
    <>
      <h1 className={SETUP_TITLE}>{t("setupWizard.cli.title")}</h1>
      <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.cli.body")}</p>
      {library === "loading" ? <p className="mt-4 text-[13px] text-ink-secondary">{t("setupWizard.cli.loading")}</p> : (
        <PickList items={items} picked={choices.cli} onToggle={(id) => set({ cli: toggle(choices.cli, id) })} search={t("setupWizard.cli.search")} empty={t("setupWizard.cli.none")}
          hint={(item) => have.has(item.id) ? <span className="mt-1 text-[11px] text-success">{t("setupWizard.cli.here")}</span> : null} />
      )}
    </>
  );
}

function OfficeStep({ choices, set, usageData }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void; usageData: boolean }) {
  const ai = choices.ai === "local" ? t("setupWizard.office.aiLocal", { model: choices.model }) : choices.ai === "subscription" ? t("setupWizard.office.aiSubscription") : t("setupWizard.office.aiLater");
  const lines = [t("setupWizard.office.summaryAi", { ai }),
    ...(choices.mcp.length ? [t("setupWizard.office.summaryMcp", { count: choices.mcp.length })] : []),
    ...(choices.cli.length ? [t("setupWizard.office.summaryCli", { count: choices.cli.length })] : [])];
  return (
    <>
      <h1 className={SETUP_TITLE}>{t("setupWizard.office.title")}</h1>
      <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.office.body")}</p>
      <ul className="mt-4 w-full rounded-xl border border-hairline bg-control px-4 py-3 text-left text-[14px] text-ink">
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
      {usageData && <label className="mt-6 flex cursor-pointer items-start gap-2 text-left text-[12px] leading-[18px] text-ink-secondary">
        <input type="checkbox" data-welcome-usage-data="" checked={choices.usageData} onChange={(event) => set({ usageData: event.target.checked })} className="mt-0.5 size-3.5 shrink-0 accent-accent" />
        <span>{t("onboarding.welcome.usageData")}{" · "}
          <a href={PRIVACY_DOCS_URL} target="_blank" rel="noopener noreferrer" className="text-accent-text hover:underline">{t("onboarding.welcome.usageDataLink")}</a></span>
      </label>}
    </>
  );
}

/** The first-run wizard for an office that was never set up: AI, its sign-in, connections, tools, then the Preparing
 * screen. Every step can be skipped. `usageData`: the box's start (null: the server keeps usage data off, no box). */
export function SetupWizard({ usageData, onUsageData, onFinished }: {
  usageData: boolean | null; onUsageData: (on: boolean) => void; onFinished: () => void;
}) {
  const [choices, setChoices] = useState<WizardChoices>(() => initialChoices(usageData ?? false));
  const [step, setStep] = useState<WizardStepId>("ai");
  const [preparing, setPreparing] = useState(false);
  const [seen, setSeen] = useState<WizardStepId[]>([]);
  const set = (next: Partial<WizardChoices>) => {
    setChoices((now) => ({ ...now, ...next }));
    if (next.usageData !== undefined) onUsageData(next.usageData);
  };
  if (preparing) return <PreparingScreen choices={choices} onDone={onFinished} />;

  const steps = stepsFor(choices);
  const labels: Record<WizardStepId, string> = { ai: t("setupWizard.step.ai"), login: t("setupWizard.step.login"), mcp: t("setupWizard.step.mcp"), cli: t("setupWizard.step.cli"), office: t("setupWizard.step.office") };
  const dots: StepDot<WizardStepId>[] = steps.map((id) => ({ id, label: labels[id], state: seen.includes(id) ? "done" : "todo" }));
  const go = (to: WizardStepId | null) => { if (to) { setSeen((now) => (now.includes(step) ? now : [...now, step])); setStep(to); } };
  const forward = nextStep(choices, step);
  const back = previousStep(choices, step);
  const last = forward === null;
  const advance = () => (last ? setPreparing(true) : go(forward));
  const skipped: Partial<WizardChoices> = step === "mcp" ? { mcp: [] } : step === "cli" ? { cli: [] } : step === "ai" ? { ai: "later" } : {};
  const skip = () => (last ? setPreparing(true) : go(nextStep({ ...choices, ...skipped }, step)));

  return (
    <div data-setup-wizard="wizard" data-step={step} className="flex min-h-full w-full flex-col items-center justify-center px-6 py-10 text-center">
      <SetupColumn wide className="gap-5">
        <div className="w-full"><StepDots steps={dots} current={step} onPick={(id) => setStep(id)} /></div>
        <div className="flex w-full flex-col items-center">
          {step === "ai" && <AiStep choices={choices} set={set} />}
          {step === "login" && <LoginStep choices={choices} next={advance} />}
          {step === "mcp" && <McpStep choices={choices} set={set} />}
          {step === "cli" && <CliStep choices={choices} set={set} />}
          {step === "office" && <OfficeStep choices={choices} set={set} usageData={usageData !== null} />}
        </div>
        <div className="mt-3 flex w-full max-w-[400px] flex-col items-center gap-2">
          <button type="button" data-wizard-next="" disabled={!canContinue(choices, step)} className={SETUP_BUTTON} onClick={advance}>
            {last ? t("setupWizard.finish") : t("setupWizard.next")}
          </button>
          {back && <button type="button" data-wizard-back="" className={SETUP_SECONDARY} onClick={() => go(back)}>{t("setupWizard.back")}</button>}
          {!last && <button type="button" data-wizard-skip="" className={SETUP_QUIET} onClick={() => { set(skipped); skip(); }}>{t("setupWizard.skip")}</button>}
        </div>
      </SetupColumn>
    </div>
  );
}
