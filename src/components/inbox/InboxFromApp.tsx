import { productName } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { setNoticeSlot, useNoticeWaiting } from "@/state/inbox-notices";

/** "From FreeRaven": where FreeRaven's own notices wait, with the buttons they had in the corner of the window. */
export function InboxFromApp() {
  const waiting = useNoticeWaiting();
  return (
    <section data-inbox-from-app aria-label={t("orgLibrary.from", { name: productName() })} hidden={!waiting} className="px-[13px] pb-1 pt-2">
      <h3 className="px-1 pb-1.5 text-[12px] font-medium text-ink-secondary">{t("orgLibrary.from", { name: productName() })}</h3>
      <div ref={setNoticeSlot} className="flex flex-col gap-2" />
    </section>
  );
}
