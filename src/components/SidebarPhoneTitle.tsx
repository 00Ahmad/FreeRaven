import { t } from "@/lib/i18n";

export function SidebarPhoneTitle() {
  return <h2 data-sidebar-phone-title className="truncate px-4 pb-2 pt-1 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">{t("sidebar.section.bots")}</h2>;
}
