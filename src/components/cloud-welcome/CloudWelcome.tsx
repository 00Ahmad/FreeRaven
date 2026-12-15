import { useEffect, useRef, useState } from "react";
import { useCloudSendNotice } from "@/components/CloudSendStrip";
import { SETUP_BODY, SETUP_QUIET, SETUP_TITLE, SetupColumn } from "@/components/onboarding/setup-look";
import { StepDots, type StepDot } from "@/components/onboarding/StepDots";
import { countedList } from "@/lib/cloud-send";
import { WindowDragStrip } from "@/components/DesktopCapabilities";
import { track } from "@/lib/analytics";
import { teamPeoplePage } from "@/lib/app-links";
import { reopenCloudIntent } from "@/lib/cloud-intent";
import {
  CLOUD_SETUP_MOVE_SKIPPED, CLOUD_WELCOME_DONE, CLOUD_WELCOME_SHOWN, WELCOME_STEPS, welcomeStepFinished, welcomeStepHint, welcomeView, welcomeViewAfter,
  type WelcomeStep, type WelcomeView,
} from "@/lib/cloud-setup";
import { dropFinishedWelcome, endWelcomeHere, keepFinishedWelcome, markWelcomeSeen, saveWelcomeHints, stepAsideWelcome, takeWelcomeRequest, useCloudWelcome, withEarlyHints } from "@/lib/cloud-welcome";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { hintSeen, type OnboardingStatus } from "@/lib/onboarding";
import { useShowThreads } from "@/lib/thread-preferences";
import type { LocaleKey } from "@/locales";
import type { CloudSendNotice } from "../../../electron/cloud-send.mjs";
import { openBot } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useCloudName } from "./parts";
import { useTeamPeople } from "@/state/team-people";
import { WelcomeBring, type BringOutcome } from "./WelcomeBring";
import { WelcomeDone, WelcomeEngine, WelcomeFiles } from "./WelcomeSteps";

const STEP_TEXT: Record<WelcomeStep, { title: LocaleKey; hint: LocaleKey }> = {
  bring: { title: "cloudWelcome.step.bring", hint: "cloudWelcome.step.bringHint" },
  engine: { title: "cloudSetup.engine.title", hint: "cloudWelcome.step.engineHint" },
  files: { title: "cloudWelcome.step.files", hint: "cloudWelcome.step.filesHint" },
};

/** Sends that carry everything (bots, skills, logins, settings and chats); one login or one item is not one. "first"
 * and "auto": an older desktop's sends by itself. */
const WHOLE_SENDS = new Set(["button", "my-cloud", "menu", "move", "first", "auto"]);

/** What came over from this computer, for the Bring step: "sent" once a whole send went through (`last` says what
 * arrived); "sending" while one runs, or while an older desktop that sends by itself has not sent yet; null otherwise
 * (none yet, a whole send failed, or a desktop too old to say, which sends no `whole`), which keeps the choice to copy
 * or start fresh. */
export function sentHere(notice: CloudSendNotice | null | undefined): { state: "sending" | "sent"; last: CloudSendNotice["last"] } | null {
  if (!notice || notice.whole === undefined) return null;
  const last = notice.last;
  const whole = Boolean(last && WHOLE_SENDS.has(last.reason));
  if (notice.running && WHOLE_SENDS.has(notice.runningReason ?? "")) return { state: "sending", last };
  if (whole && !last!.error) return { state: "sent", last };
  if (notice.auto === true && !whole) return { state: "sending", last };
  return null;
}

/** How a step shows on the rail. Bring your stuff is done only once something came over: started fresh with nothing
 * from this computer (moves not on yet, say), it shows as skipped, and while things come over, as on its way. */
export function railStatus(record: OnboardingStatus | undefined, step: WelcomeStep, sent: ReturnType<typeof sentHere>): "done" | "skipped" | "bringing" | "todo" {
  if (step !== "bring") return welcomeStepFinished(record, step) ? "done" : "todo";
  if (sent?.state === "sent") return "done";
  const skipped = hintSeen(record, CLOUD_SETUP_MOVE_SKIPPED);
  if (welcomeStepFinished(record, step) && !skipped) return "done";
  if (sent?.state === "sending") return "bringing";
  return skipped ? "skipped" : "todo";
}

const requestedView = (value: string | null): WelcomeView | null =>
  value === "done" || WELCOME_STEPS.includes(value as WelcomeStep) ? value as WelcomeView : null;

export function CloudWelcome() {
  const state = useStoreSelector((s) => ({
    config: s.config,
    bots: s.bots,
    groupsLength: s.groups.length,
    selectedId: s.selectedId,
  }), sameFields);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const welcome = useCloudWelcome();
  const people = useTeamPeople();
  const record = withEarlyHints(state.config?.onboarding, welcome.early);
  const name = useCloudName();
  const [view, setView] = useState<WelcomeView>(() => requestedView(takeWelcomeRequest()) ?? welcomeView(record));
  const heading = useRef<HTMLHeadingElement>(null);
  const navigated = useRef(false);
  const visible = state.bots.filter((bot) => !bot.hidden);
  const bot = visible.find((candidate) => candidate.chiefOfStaff) ?? visible[0] ?? null;
  const team = Boolean(state.config?.team);
  const cloudHasWork = visible.filter((candidate) => !candidate.defaultBot?.person).length > 1 || state.groupsLength > 0;
  const sendBridge = window.ogb?.remoteClient?.active ? undefined : window.ogb?.cloudSendPage;
  // An older app still offers Copy this computer by hand: it moves bots here by itself only once updated.
  const older = Boolean(sendBridge && window.ogb && "cloudMove" in window.ogb);
  const [notice] = useCloudSendNotice(sendBridge);
  const sent = sentHere(notice);
  // Main answers at once; until it does, no choice is shown that it may take back a moment later.
  const [noticeLate, setNoticeLate] = useState(false);
  useEffect(() => {
    if (!sendBridge) return;
    const timer = setTimeout(() => setNoticeLate(true), 1500);
    return () => clearTimeout(timer);
  }, [sendBridge]);
  const asking = Boolean(sendBridge) && notice === undefined && !noticeLate;

  useEffect(() => {
    markWelcomeSeen();
    if (!hintSeen(record, CLOUD_WELCOME_SHOWN)) remember([CLOUD_WELCOME_SHOWN]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    track("cloud_welcome_step", { step: view });
    if (!navigated.current) return;
    navigated.current = false;
    heading.current?.focus();
  }, [view]);

  // A team's Owner reads the finished list once: it is recorded as it shows, and stays on screen until they leave it.
  const finishedOnTeam = view === "done" && team && !hintSeen(record, CLOUD_WELCOME_DONE);
  const saved = state.config?.onboarding;
  useEffect(() => {
    if (!finishedOnTeam) return;
    keepFinishedWelcome();
    void saveWelcomeHints(saved, [CLOUD_WELCOME_DONE], dispatch);
  }, [finishedOnTeam, saved, dispatch]);
  useEffect(() => dropFinishedWelcome, []);

  const anchor = useRef<string | null>(null);
  const reanchor = useRef(false);
  useEffect(() => {
    if (!state.selectedId) return;
    if (anchor.current === null || reanchor.current) {
      anchor.current = state.selectedId;
      reanchor.current = false;
    } else if (state.selectedId !== anchor.current) stepAsideWelcome();
  }, [state.selectedId]);

  // This computer's things come over by themselves: the welcome moves on at once, with nothing to choose or press, and
  // ticks Bring your stuff only once they have come over.
  const movedOn = useRef(false);
  useEffect(() => {
    if (!sent || welcomeStepFinished(record, "bring")) return;
    const arrived = sent.state === "sent" ? [welcomeStepHint("bring")] : [];
    if (arrived.length) remember(arrived);
    if (view === "bring" && !movedOn.current) {
      movedOn.current = true;
      go(welcomeViewAfter(withEarlyHints(record, arrived), "bring"), false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent?.state]);

  const remember = (ids: string[]) => { void saveWelcomeHints(state.config?.onboarding, ids, dispatch); };
  /** `focus`: the person moved here, so the step's heading takes focus; not when the welcome moves on by itself. */
  const go = (next: WelcomeView, focus = true) => {
    navigated.current = focus;
    setView(next);
  };
  const finish = (step: WelcomeStep, extra: string[] = [], focus = true) => {
    const ids = [welcomeStepHint(step), ...extra];
    remember(ids);
    go(welcomeViewAfter(withEarlyHints(record, ids), step), focus);
  };
  const finishBring = (outcome: BringOutcome) => finish("bring", outcome === "skipped" ? [CLOUD_SETUP_MOVE_SKIPPED] : []);
  const end = (reason: "done" | "skipped") => {
    track("cloud_welcome_ended", { reason, at: view });
    remember([CLOUD_WELCOME_DONE]);
    endWelcomeHere();
  };

  const sayHi = () => {
    end("done");
    dispatch({ type: "showChat" });
    if (bot) openBot(dispatch, bot, showThreads);
  };
  const giveJob = () => {
    if (!bot) return;
    end("done");
    dispatch({ type: "showChat" });
    dispatch({ type: "select", id: bot.id });
    reopenCloudIntent(true);
  };

  let content;
  if (view === "bring" && asking) content = null;
  else if (view === "bring") {
    content = <WelcomeBring name={name} team={team} desktop={Boolean(sendBridge)} older={older} cloudHasWork={cloudHasWork} sent={sent && { state: sent.state, arrived: sent.state === "sent" && sent.last ? countedList(sent.last.sent) : null }} headingRef={heading}
      onTeam={() => { reanchor.current = true; }}
      onFinish={finishBring} />;
  } else if (view === "engine") content = <WelcomeEngine name={name} headingRef={heading} onFinish={() => finish("engine")} />;
  else if (view === "files") content = <WelcomeFiles name={name} headingRef={heading} onFinish={() => finish("files")} />;
  else content = <WelcomeDone name={name} bot={bot} team={team} headingRef={heading} onSayHi={sayHi} onJob={giveJob} invite={people?.me?.role === "owner" ? teamPeoplePage(state.config?.team) : null} />;

  const dots: StepDot<WelcomeStep>[] = WELCOME_STEPS.map((step) => {
    const status = railStatus(record, step, sent);
    return {
      id: step, label: t(STEP_TEXT[step].title), hint: t(STEP_TEXT[step].hint), state: status === "bringing" ? "busy" : status,
      marks: { "data-welcome-rail": step, "data-finished": status === "done" || undefined, "data-bringing": status === "bringing" || undefined, "data-skipped": status === "skipped" || undefined },
    };
  });

  return <main data-cloud-welcome={view} className="relative flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-app">
    <WindowDragStrip />
    <div className="flex flex-1 flex-col items-center px-6 pb-12 pt-10 text-center max-md:pt-14">
      <SetupColumn wide className="my-auto">
        <h1 className={SETUP_TITLE}>{t("cloudWelcome.title", { name })}</h1>
        <p className={cn(SETUP_BODY, "mt-2")}>{t("cloudWelcome.intro")}</p>
        <nav aria-label={t("cloudWelcome.steps")} className="mt-6 flex flex-col items-center gap-1">
          <StepDots steps={dots} current={view === "done" ? null : view} onPick={(step) => go(step)} />
          {view !== "done" && <button type="button" onClick={() => end("skipped")} className={SETUP_QUIET}>
            {t("cloudWelcome.skip")}
          </button>}
        </nav>
        <div className="@container/step mt-8 w-full min-w-0 text-left">
          <div key={view} className="animate-rise w-full">{content}</div>
        </div>
      </SetupColumn>
    </div>
  </main>;
}
