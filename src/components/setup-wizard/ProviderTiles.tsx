import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { engineReady } from "@/components/EngineLibrary";
import { needsSignIn } from "@/components/EngineSetup";
import { CodeSlot, PasteSlot, pillWay, useSignInPill } from "@/components/onboarding/SignInPill";
import { PresetProviderMark, ProviderMark } from "@/components/ProviderIcons";
import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { useStoreActions } from "@/state/store-select";
import { t } from "@/lib/i18n";
import type { InstanceInfo } from "@/state/store";
import { WIZ_CARD } from "./wizard-ui";

/** The AIs worth a tile of their own, in the order a newcomer expects them. Anything else is under "More ways". */
export const PROVIDER_ORDER = ["claudeAgent", "codex", "geminiAgent", "copilotAgent", "opencodeGo", "antigravityAgent", "kimiAgent", "grokAgent", "qwenAgent"] as const;

const SHORT_NAMES: Record<string, string> = { claudeAgent: "Claude", codex: "ChatGPT", geminiAgent: "Gemini", copilotAgent: "GitHub Copilot" };
/** What the app that gets installed is called, for "Installing Claude Code…". */
const INSTALL_NAMES: Record<string, string> = { claudeAgent: "Claude Code", codex: "Codex", geminiAgent: "Gemini CLI", copilotAgent: "GitHub Copilot", opencodeGo: "OpenCode", antigravityAgent: "Antigravity", kimiAgent: "Kimi Code", grokAgent: "Grok", qwenAgent: "Qwen Code" };
/** AIs that need no account: once their app is here they are ready (OpenCode's free models). */
const NO_ACCOUNT = new Set(["opencodeGo"]);

export const tileName = (instance: InstanceInfo): string => SHORT_NAMES[instance.driverKind] ?? instance.displayName;
export const providerConnected = (instance: InstanceInfo): boolean => engineReady(instance)
  && (instance.snapshot.authenticated === true || (NO_ACCOUNT.has(instance.driverKind) && instance.snapshot.authenticated !== false));

/** Whether tapping the AI can do the whole job on its own: install its app when it is missing (the app can do it here), then
 * sign in where the provider's own page or code is reachable from the app. An AI that stops short of that (an installer to
 * run in a terminal, an API key, a login typed in a terminal) is not a tile: it is under "More ways to connect". */
export function oneTap(instance: InstanceInfo): boolean {
  if (providerConnected(instance)) return true;
  const signIn = Boolean(instance.authentication) && !instance.snapshot.authenticationUnavailableReason;
  if (needsSignIn(instance)) return signIn;
  if (engineReady(instance)) return signIn || NO_ACCOUNT.has(instance.driverKind);
  return Boolean(instance.install?.server || instance.install?.managed) && (signIn || NO_ACCOUNT.has(instance.driverKind));
}

/** The providers to offer as tiles: the ones this computer can install or already has, that one tap can connect. */
export function offeredProviders(instances: readonly InstanceInfo[]): InstanceInfo[] {
  const shown = instances.filter((instance) => (PROVIDER_ORDER as readonly string[]).includes(instance.driverKind) && oneTap(instance));
  const first = new Map<string, InstanceInfo>();
  for (const instance of shown) if (!first.has(instance.driverKind) || (providerConnected(instance) && !providerConnected(first.get(instance.driverKind)!))) first.set(instance.driverKind, instance);
  return PROVIDER_ORDER.flatMap((kind) => first.get(kind) ?? []);
}

/** Every other AI the app knows, for "More ways to connect": whatever has no tile (no one-tap install or sign-in, or an API key). */
export function moreProviders(instances: readonly InstanceInfo[]): InstanceInfo[] {
  const tiles = offeredProviders(instances);
  const tiled = new Set(tiles.map((instance) => instance.instanceId));
  const kinds = new Map(tiles.map((instance) => [instance.driverKind, instance.access]));
  return instances.filter((instance) => !tiled.has(instance.instanceId) && (instance.install || engineReady(instance))
    && !(kinds.has(instance.driverKind) && kinds.get(instance.driverKind) === instance.access));
}

export function ProviderLogo({ driverKind, size }: { driverKind: string; size: number }) {
  return driverKind === "geminiAgent" ? <PresetProviderMark preset="google" size={size} /> : <ProviderMark driverKind={driverKind} size={size} />;
}

/** Right after an install the app is found but whether it is signed in is not known yet; wait for that before deciding. */
export function settled(instance: InstanceInfo): boolean {
  const snap = instance.snapshot;
  if (snap.state !== "available" || snap.installing || snap.unverified || snap.busy) return false;
  return snap.authenticated !== undefined || NO_ACCOUNT.has(instance.driverKind);
}

type Doing = "install" | "signin" | null;

/** One AI as a tile. Tapping it does everything: installs its app when it is missing (saying so on the tile), starts the
 * sign-in in the browser, waits, and ends on a check mark. Several can be connected. */
export function ProviderTile({ instance, onSetup }: { instance: InstanceInfo; onSetup: (instance: InstanceInfo) => void }) {
  const pill = useSignInPill(instance, "meet");
  const { slot, error: pillError, install, start, submit, cancel, way } = pill;
  const { refreshInstances } = useStoreActions();
  const [doing, setDoing] = useState<Doing>(null);
  const [chain, setChain] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [installed, setInstalled] = useState(false); // the install request came back: now the 25 s wait for the app to show up starts
  const latest = useRef(instance);
  latest.current = instance;
  const error = pillError ?? (stuck ? t("setupWizard.ai.notFound", { name: INSTALL_NAMES[instance.driverKind] ?? instance.displayName }) : null);
  const connected = providerConnected(instance);
  const name = tileName(instance);

  // After the install, go straight on to the sign-in; give up on waiting after a while.
  // The install finished but the app has not been found yet (a PATH that was read before it): look again, a few times, before giving up.
  useEffect(() => {
    if (!chain || !installed) return;
    const timer = window.setTimeout(() => { setChain(false); if (latest.current.snapshot.state !== "available") setStuck(true); }, 25_000);
    const again = window.setInterval(() => { if (!settled(latest.current) && !latest.current.snapshot.installing) void refreshInstances().catch(() => {}); }, 3_000);
    return () => { window.clearTimeout(timer); window.clearInterval(again); };
  }, [chain, installed, refreshInstances]);
  useEffect(() => {
    if (!chain || !installed || slot.kind !== "start") return;
    if (pillError || connected) return setChain(false);
    if (instance.snapshot.installing || !settled(instance)) return;
    const next = pillWay(instance, way, true);
    if (next === "sign-in" && needsSignIn(instance)) { setChain(false); setDoing("signin"); void start(); }
    else setChain(false);
  }, [chain, installed, slot.kind, pillError, connected, instance, way]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (slot.kind === "start" && !chain) setDoing(null); }, [slot.kind, chain]);

  const tap = () => {
    if (connected) return;
    setStuck(false);
    const action = engineReady(instance) && needsSignIn(instance) ? "sign-in" : pillWay(instance, way, true);
    if (action === "install" || (action === "dialog" && !engineReady(instance) && (instance.install?.server || instance.install?.managed))) { setChain(true); setInstalled(false); setDoing("install"); void install().finally(() => setInstalled(true)); }
    else if (action === "sign-in") { setDoing("signin"); void start(); }
    else onSetup(instance);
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
        {(state === "waiting" || wide) && (
          <button type="button" data-provider-cancel="" onClick={() => void cancel()} className="wiz-focus relative z-10 text-[12px] text-ink-tertiary hover:text-ink hover:underline">{t("common.cancel")}</button>
        )}
        {state === "error" && (
          <button type="button" data-provider-retry="" onClick={tap} className="wiz-focus relative z-10 rounded-full bg-ink/[0.07] px-3 py-1 text-[12px] font-medium text-ink hover:bg-ink/[0.12]">{t("setupWizard.ai.retry")}</button>
        )}
      </div>
      {state === "error" && error && <p role="alert" className="mt-1.5 px-2 text-center text-[12px] leading-[16px] text-ink-tertiary">{error}</p>}
    </div>
  );
}
