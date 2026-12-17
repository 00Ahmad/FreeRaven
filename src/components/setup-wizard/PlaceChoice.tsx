import { useState, type ReactNode } from "react";
import { Laptop, Link2 } from "lucide-react";
import { SETUP_BODY, SETUP_TITLE, SetupPage } from "@/components/onboarding/setup-look";
import { t } from "@/lib/i18n";
import { StartingServer } from "./StartingServer";

const CARD = "flex w-full items-start gap-3 rounded-2xl border border-hairline bg-control px-4 py-3 text-left transition-colors hover:bg-raised-hover motion-reduce:transition-none";

/** The desktop app's first page for an office that is not signed in: where it should run. "On this computer" starts the
 * app's own server; "another computer" is the pairing page (`other`). */
export function PlaceChoice({ other }: { other: ReactNode }) {
  const [place, setPlace] = useState<"ask" | "here" | "other">("ask");
  if (place === "other") return <>{other}</>;
  if (place === "here") return <StartingServer onBack={() => setPlace("ask")} onReady={() => location.replace("/")} />;
  return (
    <SetupPage data-setup-wizard="place">
      <h1 className={SETUP_TITLE}>{t("setupWizard.place.title")}</h1>
      <p className={`${SETUP_BODY} mt-2`}>{t("setupWizard.place.body")}</p>
      <div className="mt-6 flex w-full flex-col gap-3">
        <button type="button" data-place="here" className={CARD} onClick={() => setPlace("here")}>
          <Laptop size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-text" />
          <span><span className="block text-[15px] font-medium text-ink">{t("setupWizard.place.here")}</span>
            <span className="block text-[13px] leading-[18px] text-ink-secondary">{t("setupWizard.place.hereHint")}</span></span>
        </button>
        <button type="button" data-place="other" className={CARD} onClick={() => setPlace("other")}>
          <Link2 size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-text" />
          <span><span className="block text-[15px] font-medium text-ink">{t("setupWizard.place.other")}</span>
            <span className="block text-[13px] leading-[18px] text-ink-secondary">{t("setupWizard.place.otherHint")}</span></span>
        </button>
      </div>
    </SetupPage>
  );
}
