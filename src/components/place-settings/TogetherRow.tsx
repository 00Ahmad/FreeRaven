import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { setTogetherFromRail } from "@/lib/places";
import { MENU_ROW } from "../menu-recipe";

/** Show bots together: the same switch as Settings → Plan & billing, checked while it is on; it stays open once changed. */
export function TogetherRow({ on }: { on: boolean }) {
  const [shown, setShown] = useState(on);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setShown(on), [on]);
  const turn = () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    void setTogetherFromRail(!shown).then((now) => { setBusy(false); if (now === null) setFailed(true); else setShown(now); });
  };
  return <div data-rail-together className="flex flex-col gap-0.5">
    <button type="button" role="checkbox" aria-checked={shown} data-rail-together-row className={MENU_ROW} disabled={busy} aria-busy={busy || undefined} onClick={turn}>
      <span className="min-w-0 flex-1 truncate text-start">{t("rail.together")}</span>
      {busy ? <Loader2 size={15} aria-hidden="true" className="shrink-0 animate-spin motion-reduce:animate-none" /> : shown && <Check size={15} aria-hidden="true" className="shrink-0" />}
    </button>
    {failed && <p role="alert" className="px-1.5 pb-1 text-[12px] text-danger">{t("together.switch.failed")}</p>}
  </div>;
}
