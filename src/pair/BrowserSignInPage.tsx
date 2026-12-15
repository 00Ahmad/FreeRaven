import { useState } from "react";

import { newAttemptId, signInWithBrowserGrant } from "../lib/session";
import { t } from "../lib/i18n";
import { cn } from "../lib/cn";
import { SETUP_BODY, SETUP_BUTTON, SETUP_TITLE, SetupPage } from "../components/onboarding/setup-look";

/** Nothing is redeemed until the person continues, so a sent link never signs this browser in unseen; the credential is never shown. */
export function BrowserSignInPage({ credential, owner, team }: { credential: string; owner: string; team?: string }) {
  const [attemptId] = useState(() => newAttemptId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function continueSignIn() {
    setBusy(true);
    setError(null);
    const result = await signInWithBrowserGrant(credential, attemptId);
    if (result.ok) {
      location.replace("/");
      return;
    }
    setBusy(false);
    setError(result.error);
  }

  return (
    <SetupPage>
      <h1 className={SETUP_TITLE}>{team ? t("pair.browser.teamTitle", { team, owner }) : t("pair.browser.title", { owner })}</h1>
      <p className={cn(SETUP_BODY, "mt-2")}>{t("pair.browser.notYou")}</p>
      {error ? <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p> : null}
      <button type="button" onClick={() => void continueSignIn()} disabled={busy} className={cn(SETUP_BUTTON, "mt-6")}>
        {t(busy ? "pair.signingIn" : "pair.continue")}
      </button>
    </SetupPage>
  );
}
