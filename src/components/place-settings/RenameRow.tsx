import { useState } from "react";
import { t } from "@/lib/i18n";
import { MENU_ROW } from "../menu-recipe";

export type RenameOutcome = "saved" | "name" | "taken" | "failed";

/** A place's name in a field, saved on Enter or Save by `save`; Escape or Cancel leaves it as it was. */
export function RenameRow({ current, save: saveName, onSaved }: { current: string; save: (name: string) => Promise<RenameOutcome>; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<"taken" | "failed" | null>(null);
  const start = () => { setName(current); setSaid(null); setEditing(true); };
  const save = () => {
    const next = name.trim();
    if (!next || busy) return;
    if (next === current) { setEditing(false); return; }
    setBusy(true); setSaid(null);
    void saveName(next).then((outcome) => {
      setBusy(false);
      if (outcome === "saved") { setEditing(false); onSaved(); return; }
      setSaid(outcome === "taken" ? "taken" : "failed");
    });
  };
  if (!editing) return <button type="button" data-rail-rename className={MENU_ROW} onClick={start}>
    <span className="min-w-0 flex-1 truncate text-start">{t("rail.rename")}</span>
    <span className="min-w-0 max-w-[50%] truncate text-[12px] text-ink-tertiary">{current}</span>
  </button>;
  return <form data-rail-rename-form className="flex flex-col gap-1.5 px-1.5 pb-1" onSubmit={(event) => { event.preventDefault(); save(); }}>
    <input autoFocus value={name} maxLength={80} disabled={busy} aria-label={t("rail.rename")} aria-invalid={said ? true : undefined}
      onChange={(event) => { setName(event.target.value); setSaid(null); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setEditing(false); } }}
      className="h-8 w-full rounded-md border border-hairline/60 bg-inset px-2 text-[13px] text-ink outline-none focus:border-accent/50" />
    {said && <p role="alert" className="text-[12px] text-danger">{t(said === "taken" ? "rail.localTaken" : "rail.localFailed")}</p>}
    <div className="flex gap-2">
      <button type="submit" data-rail-rename-save className="ui-button ui-button-primary" disabled={busy || !name.trim()}>{t("rail.renameSave")}</button>
      <button type="button" className="ui-button" disabled={busy} onClick={() => setEditing(false)}>{t("rail.removeNo")}</button>
    </div>
  </form>;
}
