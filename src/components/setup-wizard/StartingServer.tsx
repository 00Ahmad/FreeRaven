import { useCallback, useEffect, useRef, useState } from "react";
import { SetupMark } from "@/components/onboarding/setup-look";
import { t } from "@/lib/i18n";
import { isConnected, readSessionState } from "@/lib/session";
import { PillButton, QuietButton, WIZ_SUB, WIZ_TITLE, WizardFrame } from "./wizard-ui";

/** How long the server gets to answer, and how often it is asked. */
export const START_TIMEOUT_MS = 60_000;
export const START_POLL_MS = 1_500;

type Phase = "starting" | "waiting" | "signing" | "ready" | "failed";

/** "On this computer": asks the desktop app for its own server, then waits until it answers and signs this window in. */
export function StartingServer({ onBack, onOther, onReady }: { onBack?: () => void; onOther?: () => void; onReady: () => void }) {
  const [phase, setPhase] = useState<Phase>("starting");
  const run = useRef(0);

  const start = useCallback(async () => {
    const mine = ++run.current;
    const live = () => run.current === mine;
    setPhase("starting");
    const bridge = window.ogb?.workspaces;
    try {
      // On the app's own page the server already runs; from a saved server's page this brings the window back to it.
      if (window.ogb?.app?.ownPage === false) await bridge?.thisComputer?.();
    } catch {
      // The poll below reports what is still wrong.
    }
    if (!live()) return;
    setPhase("waiting");
    const until = Date.now() + START_TIMEOUT_MS;
    while (live() && Date.now() < until) {
      const session = await readSessionState();
      if (!live()) return;
      if (isConnected(session)) {
        setPhase("signing");
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (!live()) return;
        setPhase("ready");
        setTimeout(() => live() && onReady(), 500);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, START_POLL_MS));
    }
    if (live()) setPhase("failed");
  }, [onReady]);

  useEffect(() => {
    void start();
    return () => { run.current += 1; };
  }, [start]);

  const order: Phase[] = ["starting", "waiting", "signing", "ready"];
  const label = phase === "starting" ? t("setupWizard.start.starting") : phase === "waiting" ? t("setupWizard.start.waiting") : phase === "signing" ? t("setupWizard.start.signing") : t("setupWizard.start.ready");
  if (phase === "failed") {
    return (
      <WizardFrame step="start-failed" {...(onBack ? { onBack } : {})} mark footer={undefined}>
        <h1 className={WIZ_TITLE}>{t("setupWizard.start.failedTitle")}</h1>
        <p role="alert" className={WIZ_SUB}>{t("setupWizard.start.failedBody")}</p>
        <div className="mt-10 flex flex-col items-center gap-3">
          <PillButton data-start-retry="" onClick={() => void start()}>{t("setupWizard.start.retry")}</PillButton>
          {onOther ?? onBack ? <QuietButton onClick={onOther ?? onBack}>{t("setupWizard.place.other")}</QuietButton> : null}
        </div>
      </WizardFrame>
    );
  }
  const progress = (order.indexOf(phase) + 1) / order.length;
  return (
    <WizardFrame step="starting" {...(onBack ? { onBack } : {})}>
      <div aria-busy={phase !== "ready"} className="flex flex-col items-center">
        <div className={phase === "ready" ? "wiz-pop" : "wiz-breathe"}><SetupMark /></div>
        <h1 className={`${WIZ_TITLE} mt-8`}>{t("setupWizard.start.title")}</h1>
        <p role="status" data-start-phase={phase} className={`${WIZ_SUB} h-6`}>{label}</p>
        <div className="mt-8 h-1 w-48 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
    </WizardFrame>
  );
}
