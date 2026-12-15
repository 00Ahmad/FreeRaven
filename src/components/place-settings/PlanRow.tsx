import { useState } from "react";
import { t } from "@/lib/i18n";
import { computerName, editLocal, type RailPlace } from "@/lib/places";
import { Select } from "../Select";

/** Which AI plan an office signs in with: its own, This computer's, or another office's. Takes effect when the office next opens. */
export function PlanRow({ place, others }: { place: RailPlace; others: RailPlace[] }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const value = place.shareFrom ?? "own";
  const lends = others.some((other) => other.shareFrom === place.profile);
  const sources = others.filter((other) => other.profile && other.profile !== place.profile && !other.shareFrom);
  const change = (next: string) => {
    if (busy || next === value) return;
    setBusy(true); setFailed(false);
    void editLocal(place.id, { shareFrom: next === "own" ? null : next }).then((outcome) => { setBusy(false); if (outcome !== "saved") setFailed(true); });
  };
  return <div data-rail-plan className="px-2 pb-1.5 pt-1">
    <label className="block text-[12px] text-ink-secondary" htmlFor={`plan-${place.id}`}>{t("rail.planTitle")}</label>
    <Select id={`plan-${place.id}`} value={value} disabled={busy} size="sm" onChange={(event) => change(event.target.value)} className="mt-0.5">
      <option value="own">{t("rail.planOwn")}</option>
      {!lends && <option value="main">{t("rail.planMain")}</option>}
      {!lends && sources.map((other) => <option key={other.id} value={other.profile}>{t("rail.planFrom", { name: computerName(other) })}</option>)}
    </Select>
    <p className="pt-0.5 text-[12px] text-ink-tertiary">{t(lends ? "rail.planLends" : "rail.planNote")}</p>
    {failed && <p role="alert" className="text-[12px] text-danger">{t("rail.planFailed")}</p>}
  </div>;
}
