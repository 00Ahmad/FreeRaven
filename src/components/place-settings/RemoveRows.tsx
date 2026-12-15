import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { computerName, removeLocal, removePlace, type RailPlace } from "@/lib/places";
import { MENU_ROW } from "../menu-recipe";

const DANGER_ROW = cn(MENU_ROW, "text-danger");

/** Remove from list, asked first: a Cloud is taken off the person's list at the Admin; a server saved by hand is forgotten here. */
export function RemoveRow({ place, onRemoved }: { place: RailPlace; onRemoved: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<"refused" | "failed" | null>(null);
  const confirm = () => {
    setBusy(true); setSaid(null);
    void removePlace(place.id).then((outcome) => {
      setBusy(false);
      if (outcome === "removed" || outcome === "gone") { onRemoved(); return; }
      setAsking(false); setSaid(outcome === "refused" ? "refused" : "failed");
    });
  };
  return <div data-rail-remove className="flex flex-col gap-1.5">
    {asking
      ? <div role="alertdialog" aria-label={t("rail.remove")} className="flex flex-col gap-2 px-1.5 py-1">
        <p className="text-[12px] leading-snug text-ink">{t(place.forget ? "rail.removeServerAsk" : "rail.removeAsk", { name: place.name })}</p>
        <div className="flex gap-2">
          <button type="button" data-rail-remove-confirm className="ui-button ui-button-primary" disabled={busy} onClick={confirm}>{t("rail.removeYes")}</button>
          <button type="button" className="ui-button" disabled={busy} onClick={() => setAsking(false)}>{t("rail.removeNo")}</button>
        </div>
      </div>
      : <button type="button" data-rail-remove-ask className={DANGER_ROW} onClick={() => { setSaid(null); setAsking(true); }}>{t("rail.remove")}</button>}
    {said && <p role="alert" className="px-1.5 pb-1 text-[12px] text-danger">{t(said === "refused" ? "rail.removeRefused" : "rail.removeFailed")}</p>}
  </div>;
}

/** Remove an office, asked first: main stops it first if it runs, and its folder goes to the Trash. */
export function RemoveLocalRow({ place, onRemoved }: { place: RailPlace; onRemoved: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = () => {
    setBusy(true); setFailed(false);
    void removeLocal(place.id).then((outcome) => {
      setBusy(false);
      if (outcome === "removed") { onRemoved(); return; }
      setAsking(false); setFailed(true);
    });
  };
  const ask = t(window.ogb?.platform === "win32" ? "rail.localRemoveAskWin" : "rail.localRemoveAsk", { name: computerName(place) });
  return <div data-rail-remove className="flex flex-col gap-1.5">
    {asking
      ? <div role="alertdialog" aria-label={t("rail.localRemove")} className="flex flex-col gap-2 px-1.5 py-1">
        <p className="text-[12px] leading-snug text-ink">{ask}</p>
        <div className="flex gap-2">
          <button type="button" data-rail-remove-confirm className="ui-button ui-button-primary inline-flex items-center gap-1.5" disabled={busy} onClick={confirm}>
            {busy && <Loader2 size={13} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{t("rail.removeYes")}
          </button>
          <button type="button" data-rail-remove-cancel className="ui-button" disabled={busy} onClick={() => setAsking(false)}>{t("rail.removeNo")}</button>
        </div>
      </div>
      : <button type="button" data-rail-remove-ask className={DANGER_ROW} onClick={() => { setFailed(false); setAsking(true); }}>{t("rail.localRemove")}</button>}
    {failed && <p role="alert" className="px-1.5 pb-1 text-[12px] text-danger">{t("rail.localRemoveFailed")}</p>}
  </div>;
}
