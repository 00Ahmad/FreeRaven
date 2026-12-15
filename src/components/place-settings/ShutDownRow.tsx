import { useState } from "react";
import { Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { stopLocal, type RailPlace } from "@/lib/places";
import { MENU_ROW } from "../menu-recipe";

/** Shut down office: one click, no questions, since nothing is deleted. */
export function ShutDownRow({ place, onDone }: { place: RailPlace; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const shutDown = () => {
    setBusy(true); setFailed(false);
    void stopLocal(place.id).then((outcome) => { setBusy(false); if (outcome === "stopped") onDone(); else setFailed(true); });
  };
  return <div data-rail-shutdown className="flex flex-col gap-1">
    <button type="button" className={MENU_ROW} disabled={busy} onClick={shutDown}>
      {busy && <Loader2 size={13} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{t("rail.shutDown")}
    </button>
    {failed && <p role="alert" className="px-1.5 text-[12px] text-danger">{t("rail.shutDownFailed")}</p>}
  </div>;
}
