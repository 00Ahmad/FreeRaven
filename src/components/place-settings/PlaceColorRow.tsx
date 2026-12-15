import { useState, type ReactNode } from "react";
import type { CloudSwatch } from "../../../electron/cloud-list.mjs";
import type { PlaceColorOutcome } from "../../../electron/place-look.mjs";
import { t } from "@/lib/i18n";
import { editLocal, recolorPlace, type RailPlace } from "@/lib/places";
import { SwatchRadios } from "../SwatchRadios";

function ColorField({ name, value, disabled = false, onChange, children }: { name: string; value: CloudSwatch | null; disabled?: boolean; onChange: (swatch: CloudSwatch) => void; children?: ReactNode }) {
  return <>
    <p className="px-2 pt-1 text-[12px] text-ink-secondary">{t("placeLook.title")}</p>
    <div className="px-2 pb-1.5 pt-0.5" data-rail-color>
      <SwatchRadios value={value} onChange={onChange} label={t("placeLook.aria", { name })} disabled={disabled} offset="menu" none />
    </div>
    {children}
  </>;
}

/** A Cloud's or a server's colour, saved by main for every place whatever its server runs; a team member sees who may change it. */
export function ListedColorRow({ place, name, onSaved }: { place: RailPlace; name: string; onSaved: () => void }) {
  const paint = place.paint;
  const [pending, setPending] = useState<CloudSwatch | null>(null);
  const [outcome, setOutcome] = useState<PlaceColorOutcome | null>(null);
  if (!paint) return null;
  const choose = (swatch: CloudSwatch) => {
    if (paint.locked || pending || swatch === paint.swatch) return;
    setPending(swatch); setOutcome(null);
    void recolorPlace(place.id, swatch).then((answer) => { setPending(null); setOutcome(answer); if (answer === "saved") onSaved(); });
  };
  const note = paint.locked === "member" || outcome === "refused" ? t("placeLook.member") : paint.locked === "signed-out" ? t("placeLook.signedOut")
    : outcome === "unsupported" ? t("placeLook.unsupported") : null;
  return <ColorField name={name} value={pending ?? paint.swatch} disabled={Boolean(paint.locked)} onChange={choose}>
    {note && <p data-rail-menu-note className="px-2 pb-1 text-[12px] text-ink-secondary">{note}</p>}
    {outcome === "failed" && <p role="alert" className="px-2 pb-1 text-[12px] text-danger">{t("placeLook.failed")}</p>}
  </ColorField>;
}

export function OfficeColorRow({ place, name, onSaved }: { place: RailPlace; name: string; onSaved: () => void }) {
  const [pending, setPending] = useState<CloudSwatch | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const swatch = place.paint?.swatch ?? null;
  const choose = (next: CloudSwatch) => {
    const value = next === "slate" ? null : next;
    if (pending !== undefined || value === swatch) return;
    setPending(value); setFailed(false);
    void editLocal(place.id, { color: value }).then((outcome) => { setPending(undefined); if (outcome === "saved") onSaved(); else setFailed(true); });
  };
  return <div data-rail-local-color className="contents">
    <ColorField name={name} value={(pending === undefined ? swatch : pending) ?? "slate"} onChange={choose}>
      {failed && <p role="alert" className="px-2 pb-1 text-[12px] text-danger">{t("placeLook.failed")}</p>}
    </ColorField>
  </div>;
}
