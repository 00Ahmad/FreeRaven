import { House } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { RailPlace } from "@/lib/places";
import { MENU_ROW } from "../menu-recipe";

/** Make … my home for a server: it asks first, in MakeHomeConfirm, drawn by whoever opened these settings. */
export function MakeHomeRow({ place, onAsk }: { place: RailPlace; onAsk: (place: RailPlace) => void }) {
  return <div data-rail-make-home className="flex flex-col gap-0.5">
    <button type="button" data-rail-make-home-start className={cn(MENU_ROW, "h-auto min-h-[30px] items-start py-1.5 touch:h-auto")} onClick={() => onAsk(place)}>
      <House size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span className="flex min-w-0 flex-col text-start">
        <span className="text-[13px] text-ink">{t("rail.makeHome", { name: place.name })}</span>
        <span className="text-[12px] leading-snug text-ink-secondary">{t("rail.makeHomeSub", { name: place.name })} {t("rail.makeHomeDataStays", { name: place.name })}</span>
      </span>
    </button>
  </div>;
}
