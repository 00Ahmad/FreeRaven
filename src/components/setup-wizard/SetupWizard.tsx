import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadCliLibrary, type CliLibraryState } from "@/lib/cli-library";
import { t } from "@/lib/i18n";
import { CLI_CATEGORIES, CLI_LIBRARY } from "../../../shared/cli-library";
import { MCP_LIBRARY_CATEGORIES } from "../../../shared/mcp-library";
import { AiStep, useConnectedNames } from "./AiStep";
import { LocalModels } from "./LocalModels";
import { NameStep } from "./NameStep";
import { PickGrid } from "./PickGrid";
import { PreparingScreen } from "./PreparingScreen";
import { ReviewStep } from "./ReviewStep";
import {
  WIZARD_STEPS, canContinue, cleanOfficeName, initialChoices, isPlaceholderOfficeName, nextStep, oneClickMcp, prepPlan, previousStep, toggle,
  type WizardChoices, type WizardStepId,
} from "./wizard-logic";
import { PillButton, WizardFrame, useWizardKeys } from "./wizard-ui";

/** Names this office through the desktop app. Anything but a clash with another office's name lets the wizard go on:
 * the name can always be changed later in the office's own settings. */
async function saveName(choices: WizardChoices): Promise<"saved" | "taken" | "skipped"> {
  const name = cleanOfficeName(choices.name);
  const bridge = window.ogb?.workspaces?.local;
  if ((!name && !choices.color) || !bridge?.nameThis) return "skipped";
  try {
    const done = await bridge.nameThis(name, choices.color);
    return done.outcome === "saved" ? "saved" : done.outcome === "taken" ? "taken" : "skipped";
  } catch {
    return "skipped";
  }
}

function McpStep({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const items = useMemo(() => oneClickMcp().map((entry) => ({ id: entry.id, name: entry.name, description: entry.description, category: entry.category })), []);
  return <PickGrid title={t("setupWizard.mcp.title")} body={t("setupWizard.mcp.body")} items={items} categories={MCP_LIBRARY_CATEGORIES} picked={choices.mcp}
    onToggle={(id) => set({ mcp: toggle(choices.mcp, id) })} search={t("setupWizard.mcp.search")} empty={t("setupWizard.pick.none")} />;
}

function CliStep({ choices, set }: { choices: WizardChoices; set: (next: Partial<WizardChoices>) => void }) {
  const [library, setLibrary] = useState<CliLibraryState | null | "loading">("loading");
  useEffect(() => {
    let live = true;
    loadCliLibrary().then((state) => live && setLibrary(state), () => live && setLibrary(null));
    return () => { live = false; };
  }, []);
  const managers = library && library !== "loading" ? library.managers : [];
  // With no list from the server, offer everything; the install itself says what it cannot do.
  const items = useMemo(() => CLI_LIBRARY.filter((entry) => !managers.length || managers.some((manager) => entry.install[manager]))
    .map((entry) => ({ id: entry.id, name: entry.name, description: entry.description, category: entry.category })), [managers]);
  const have = new Set(library && library !== "loading" ? library.statuses.filter((status) => status.installed).map((status) => status.id) : []);
  return <PickGrid title={t("setupWizard.cli.title")} body={t("setupWizard.cli.body")} items={items} categories={CLI_CATEGORIES} picked={choices.cli} loading={library === "loading"}
    onToggle={(id) => set({ cli: toggle(choices.cli, id) })} search={t("setupWizard.cli.search")} empty={t("setupWizard.pick.none")}
    note={(item) => (have.has(item.id) ? t("setupWizard.cli.here") : null)} />;
}

/** The first-run wizard for an office that was never set up: its name, an AI, connections and tools, then the Preparing
 * screen. Every step can be skipped. `usageData`: the box's start (null: the server keeps usage data off, no box). */
export function SetupWizard({ usageData, onUsageData, onFinished }: {
  usageData: boolean | null; onUsageData: (on: boolean) => void; onFinished: () => void;
}) {
  const [choices, setChoices] = useState<WizardChoices>(() => initialChoices(usageData ?? false));
  const [step, setStep] = useState<WizardStepId>("name");
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [aiView, setAiView] = useState<"choose" | "local">("choose");
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const connected = useConnectedNames();
  const set = useCallback((next: Partial<WizardChoices>) => {
    setChoices((now) => ({ ...now, ...next }));
    if (next.name !== undefined) setNameError(null);
    if (next.usageData !== undefined) onUsageData(next.usageData);
  }, [onUsageData]);

  // An office made from the rail's "+" already has the name typed there: the name step starts from it, unless typing began first.
  useEffect(() => {
    let live = true;
    void window.ogb?.workspaces?.local?.thisOne?.().then((one) => {
      if (!live || !one) return;
      const typed = cleanOfficeName(one.name ?? ""), name = isPlaceholderOfficeName(typed) ? "" : typed;
      setChoices((now) => (now.name || now.color ? now : { ...now, ...(name ? { name } : {}), ...(one.color ? { color: one.color } : {}) }));
    }, () => {});
    return () => { live = false; };
  }, []);

  const go = (to: WizardStepId, way: "forward" | "back") => { setDirection(way); setStep(to); };
  // Finish is chosen: the office is no longer a half-made one that leaving it would remove.
  const finish = () => {
    void Promise.resolve(window.ogb?.workspaces?.local?.finishSetup?.()).catch(() => {});
    if (prepPlan(choices).length === 0) onFinished(); else setPreparing(true);
  };
  const forward = nextStep(step);
  const back = aiView === "local" ? () => { setDirection("back"); setAiView("choose"); } : previousStep(step) ? () => go(previousStep(step)!, "back") : null;
  const last = forward === null;

  const advance = async () => {
    if (saving) return;
    if (aiView === "local") { setDirection("back"); return setAiView("choose"); }
    if (step === "name") {
      setSaving(true);
      const outcome = await saveName(choices);
      setSaving(false);
      if (outcome === "taken") return setNameError(t("setupWizard.name.taken"));
    }
    if (forward) go(forward, "forward"); else finish();
  };
  const skip = () => {
    if (saving || !forward) return;
    if (step === "mcp") set({ mcp: [] });
    if (step === "cli") set({ cli: [] });
    go(forward, "forward");
  };
  useWizardKeys({ onEnter: () => void advance(), onEscape: back ?? undefined, enabled: !preparing });

  if (preparing) return <PreparingScreen choices={choices} onDone={onFinished} />;

  const index = WIZARD_STEPS.indexOf(step);
  const localView = step === "ai" && aiView === "local";
  const label = localView ? t("setupWizard.done") : last ? t("setupWizard.finish") : t("setupWizard.next");
  return (
    <WizardFrame step={localView ? "ai-local" : step} direction={direction} wide={step === "ai" || step === "mcp" || step === "cli"} mark={step === "name"}
      dots={{ count: WIZARD_STEPS.length, at: index }} onBack={back} onSkip={!last && !localView ? skip : null}
      footer={<PillButton data-wizard-next="" disabled={!canContinue(choices, step) || saving} onClick={() => void advance()}>
        {saving ? <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}{label}</PillButton>}>
      {step === "name" && <NameStep choices={choices} set={set} error={nameError} />}
      {step === "ai" && (localView ? <LocalModels choices={choices} set={set} /> : <AiStep choices={choices} onLocal={() => { setDirection("forward"); setAiView("local"); }} />)}
      {step === "mcp" && <McpStep choices={choices} set={set} />}
      {step === "cli" && <CliStep choices={choices} set={set} />}
      {step === "review" && <ReviewStep choices={choices} set={set} usageData={usageData !== null} connected={connected} />}
    </WizardFrame>
  );
}
