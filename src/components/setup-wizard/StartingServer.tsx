import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, LoaderCircle } from "lucide-react";
import { SETUP_BUTTON, SETUP_QUIET, SETUP_SECONDARY, SETUP_TITLE, SETUP_BODY, SetupPage } from "@/components/onboarding/setup-look";
import { t } from "@/lib/i18n";
import { isConnected, readSessionState } from "@/lib/session";

/** How long the server gets to answer, and how often it is asked. */
export const START_TIMEOUT_MS = 60_000;
export const START_POLL_MS = 1_500;

type Phase = "starting" | "waiting" | "signing" | "ready" | "failed";

/** "On this computer": asks the desktop app for its own server, then waits until it answers and signs this window in. */
export function StartingServer({ onBack, onReady }: { onBack: () => void; onReady: () => void }) {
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

  if (phase === "failed") {
    return (
      <SetupPage data-setup-wizard="start-failed">
        <AlertTriangle size={28} aria-hidden="true" className="text-danger" />
        <h1 className={`${SETUP_TITLE} mt-4`}>{t("setupWizard.start.failedTitle")}</h1>
        <p role="alert" className={`${SETUP_BODY} mt-2`}>{t("setupWizard.start.failedBody")}</p>
        <div className="mt-6 flex w-full flex-col gap-2">
          <button type="button" className={SETUP_BUTTON} data-start-retry="" onClick={() => void start()}>{t("setupWizard.start.retry")}</button>
          <button type="button" className={SETUP_SECONDARY} onClick={onBack}>{t("setupWizard.place.other")}</button>
        </div>
      </SetupPage>
    );
  }
  const rows: { id: Phase; label: string }[] = [
    { id: "starting", label: t("setupWizard.start.starting") },
    { id: "waiting", label: t("setupWizard.start.waiting") },
    { id: "signing", label: t("setupWizard.start.signing") },
  ];
  const order: Phase[] = ["starting", "waiting", "signing", "ready"];
  return (
    <SetupPage data-setup-wizard="starting" aria-busy={phase !== "ready"}>
      <h1 className={SETUP_TITLE}>{t("setupWizard.start.title")}</h1>
      <ul role="status" className="mt-6 flex w-full flex-col gap-2 text-left">
        {rows.map((row) => {
          const done = order.indexOf(phase) > order.indexOf(row.id);
          const here = phase === row.id;
          return (
            <li key={row.id} data-start-step={row.id} data-state={done ? "done" : here ? "busy" : "todo"} className="flex items-center gap-2 text-[14px] text-ink-secondary">
              {done ? <Check size={15} className="text-success" aria-hidden="true" /> : here ? <LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <span className="size-[15px]" />}
              <span className={here || done ? "text-ink" : undefined}>{row.label}</span>
            </li>
          );
        })}
      </ul>
      {phase === "ready" && <p className={`${SETUP_BODY} mt-4`}>{t("setupWizard.start.ready")}</p>}
      <button type="button" className={`${SETUP_QUIET} mt-6`} onClick={onBack}>{t("setupWizard.place.back")}</button>
    </SetupPage>
  );
}
