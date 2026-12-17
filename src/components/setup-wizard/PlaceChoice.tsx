import { useState, type ReactNode } from "react";
import { ChevronRight, Laptop, Link2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { StartingServer } from "./StartingServer";
import { WIZ_CARD, WIZ_SUB, WIZ_TITLE, WizardFrame, useWizardKeys } from "./wizard-ui";

function Place({ id, icon, title, hint, onClick }: { id: string; icon: ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" data-place={id} onClick={onClick} className={`${WIZ_CARD} flex w-full items-center gap-5 px-6 py-5`}>
      <span className="flex size-14 shrink-0 items-center justify-center rounded-[16px] bg-app/70 text-accent-text ring-1 ring-ink/[0.06]" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[18px] font-semibold tracking-[-0.012em] text-ink">{title}</span>
        <span className="mt-0.5 block text-[14px] leading-[20px] text-ink-secondary">{hint}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
    </button>
  );
}

/** The desktop app's first page for an office that is not signed in: where it should run. "On this computer" starts the
 * app's own server; "another computer" is the pairing page (`other`). */
export function PlaceChoice({ other }: { other: ReactNode }) {
  const [place, setPlace] = useState<"ask" | "here" | "other">("ask");
  useWizardKeys({ onEnter: () => setPlace("here"), enabled: place === "ask" });
  if (place === "other") return <>{other}</>;
  if (place === "here") return <StartingServer onBack={() => setPlace("ask")} onReady={() => location.replace("/")} />;
  return (
    <WizardFrame step="place" mark>
      <h1 className={WIZ_TITLE}>{t("setupWizard.place.title")}</h1>
      <p className={WIZ_SUB}>{t("setupWizard.place.body")}</p>
      <div className="mt-10 flex w-full flex-col gap-3.5">
        <Place id="here" icon={<Laptop size={26} />} title={t("setupWizard.place.here")} hint={t("setupWizard.place.hereHint")} onClick={() => setPlace("here")} />
        <Place id="other" icon={<Link2 size={26} />} title={t("setupWizard.place.other")} hint={t("setupWizard.place.otherHint")} onClick={() => setPlace("other")} />
      </div>
    </WizardFrame>
  );
}
