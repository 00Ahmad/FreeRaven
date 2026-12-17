import { useEffect, useState } from "react";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { engineReady } from "@/components/EngineLibrary";
import { needsSignIn } from "@/components/EngineSetup";
import { CodeSlot, PasteSlot, pillWay, useSignInPill } from "@/components/onboarding/SignInPill";
import { PresetProviderMark, ProviderMark } from "@/components/ProviderIcons";
import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { InstanceInfo } from "@/state/store";
import { WIZ_CARD } from "./wizard-ui";

/** The AIs worth a tile of their own, in the order a newcomer expects them. Anything else is under "More ways". */
export const PROVIDER_ORDER = ["claudeAgent", "codex", "geminiAgent", "copilotAgent", "grokAgent", "opencodeGo", "antigravityAgent", "kimiAgent", "qwenAgent"] as const;

const SHORT_NAMES: Record<string, string> = { claudeAgent: "Claude", codex: "ChatGPT", geminiAgent: "Gemini", copilotAgent: "GitHub Copilot" };
/** What the app that gets installed is called, for "Installing Claude Code…". */
const INSTALL_NAMES: Record<string, string> = { claudeAgent: "Claude Code", codex: "Codex", geminiAgent: "Gemini CLI", copilotAgent: "GitHub Copilot" };

export const tileName = (instance: InstanceInfo): string => SHORT_NAMES[instance.driverKind] ?? instance.displayName;
export const providerConnected = (instance: InstanceInfo): boolean => engineReady(instance) && instance.snapshot.authenticated === true;

/** The providers to offer: the ones this computer can install or already has. */
export function offeredProviders(instances: readonly InstanceInfo[]): InstanceInfo[] {
  const shown = instances.filter((instance) => (PROVIDER_ORDER as readonly string[]).includes(instance.driverKind) && (instance.install || engineReady(instance)));
  const first = new Map<string, InstanceInfo>();
  for (const instance of shown) if (!first.has(instance.driverKind) || (providerConnected(instance) && !providerConnected(first.get(instance.driverKind)!))) first.set(instance.driverKind, instance);
  return PROVIDER_ORDER.flatMap((kind) => first.get(kind) ?? []);
}

export function ProviderLogo({ driverKind, size }: { driverKind: string; size: number }) {
  return driverKind === "geminiAgent" ? <PresetProviderMark preset="google" size={size} /> : <ProviderMark driverKind={driverKind} size={size} />;
}

type Doing = "install" | "signin" | null;

/** One AI as a tile. Tapping it does everything: installs its app when it is missing (saying so on the tile), starts the
 * sign-in in the browser, waits, and ends on a check mark. Several can be connected. */
export function ProviderTile({ instance, onDialog }: { instance: InstanceInfo; onDialog: () => void }) {
  const pill = useSignInPill(instance, "meet");
  const { slot, error, install, start, submit, way } = pill;
  const [doing, setDoing] = useState<Doing>(null);
  const [chain, setChain] = useState(false);
  const connected = providerConnected(instance);
  const name = tileName(instance);

  // After the install, go straight on to the sign-in; give up on waiting after a while.
  useEffect(() => {
    if (!chain) return;
    const timer = window.setTimeout(() => setChain(false), 20_000);
    return () => window.clearTimeout(timer);
  }, [chain]);
  useEffect(() => {
    if (!chain || slot.kind !== "start") return;
    if (error || connected) return setChain(false);
    if (instance.snapshot.installing) return;
    const next = pillWay(instance, way);
    if (next === "sign-in" && needsSignIn(instance)) { setChain(false); setDoing("signin"); void start(); }
    else if (next === "dialog" && instance.snapshot.state === "available") { setChain(false); onDialog(); }
  }, [chain, slot.kind, error, connected, instance, way]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (slot.kind === "start" && !chain) setDoing(null); }, [slot.kind, chain]);

  const tap = () => {
    if (connected) return;
    const action = engineReady(instance) && needsSignIn(instance) ? "sign-in" : pillWay(instance, way);
    if (action === "install") { setChain(true); setDoing("install"); void install(); }
    else if (action === "sign-in") { setDoing("signin"); void start(); }
    else onDialog();
  };

  const installing = !connected && (doing === "install" || instance.snapshot.installing === true);
  const state: "connected" | "installing" | "starting" | "waiting" | "code" | "paste" | "error" | "idle" =
    connected ? "connected" : slot.kind === "paste" ? "paste" : slot.kind === "code" ? "code" : slot.kind === "waiting" || slot.kind === "terminal" ? "waiting"
    : installing ? "installing" : slot.kind === "busy" || chain ? "starting" : error ? "error" : "idle";
  const link = slot.kind === "waiting" || slot.kind === "code" ? slot.link : null;
  const caption = state === "connected" ? t("setupWizard.ai.connected")
    : state === "installing" ? t("setupWizard.ai.installing", { name: INSTALL_NAMES[instance.driverKind] ?? name })
    : state === "starting" ? t("setupWizard.ai.opening")
    : state === "waiting" ? t("setupWizard.ai.waiting")
    : state === "code" ? t("setupWizard.ai.codeHint")
    : state === "paste" ? t("setupWizard.ai.pasteHint")
    : state === "error" ? t("setupWizard.ai.error")
    : engineReady(instance) ? t("setupWizard.ai.signInTap") : t("setupWizard.ai.tapToConnect");
  const busy = state === "installing" || state === "starting" || state === "waiting";
  const wide = state === "paste" || state === "code";

  return (
    <div data-provider={instance.driverKind} data-state={state} className={cn(wide && "col-span-full")}>
      <div className={cn(WIZ_CARD, "relative flex min-h-[112px] flex-col items-center justify-center gap-1.5 px-3 py-3 text-center", wide && "min-h-0 flex-row gap-4 px-5 py-4 text-left",
        state === "connected" && "border-success/60 bg-success/[0.07]", state === "error" && "border-danger/50")}>
        {!wide && <button type="button" aria-label={`${name}. ${caption}`} aria-busy={busy} onClick={tap} disabled={busy} className="wiz-focus absolute inset-0 rounded-[20px] disabled:cursor-default" />}
        <span className={cn("pointer-events-none flex size-[52px] shrink-0 items-center justify-center rounded-[14px] bg-app/70 shadow-sm ring-1 ring-ink/[0.06]", busy && "wiz-breathe")}><ProviderLogo driverKind={instance.driverKind} size={32} /></span>
        <span className={cn("pointer-events-none min-w-0", wide && "flex-1")}>
          <span className="block text-[16px] font-semibold tracking-[-0.01em] text-ink">{name}</span>
          <span role="status" className={cn("mt-0.5 flex items-center justify-center gap-1.5 text-[13px] leading-[17px]", wide && "justify-start",
            state === "connected" ? "text-success" : state === "error" ? "text-danger" : "text-ink-tertiary")}>
            {busy && <LoaderCircle size={13} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {state === "error" && <TriangleAlert size={13} className="shrink-0" aria-hidden="true" />}
            <span>{caption}</span>
          </span>
        </span>
        {state === "connected" && <span className="wiz-pop absolute right-3 top-3 flex size-6 items-center justify-center rounded-full bg-success text-white" data-connected=""><Check size={14} strokeWidth={3} aria-hidden="true" /></span>}
        {wide && slot.kind === "paste" && <PasteSlot name={name} onSubmit={(code) => void submit(code)} />}
        {wide && slot.kind === "code" && <CodeSlot code={slot.code} />}
        {state === "waiting" && link && (
          <button type="button" onClick={() => void openExternalLink(link).catch(() => {})} className="wiz-focus relative z-10 text-[12px] text-accent-text hover:underline">{t("setupWizard.ai.openAgain")}</button>
        )}
        {state === "error" && (
          <button type="button" data-provider-retry="" onClick={tap} className="wiz-focus relative z-10 rounded-full bg-ink/[0.07] px-3 py-1 text-[12px] font-medium text-ink hover:bg-ink/[0.12]">{t("setupWizard.ai.retry")}</button>
        )}
      </div>
      {state === "error" && error && <p role="alert" className="mt-1.5 px-2 text-center text-[12px] leading-[16px] text-ink-tertiary">{error}</p>}
    </div>
  );
}
