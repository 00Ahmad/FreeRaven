import { t } from "@/lib/i18n";

const NOTE = "px-2 text-[12px] leading-4 text-ink-tertiary";

export function HiddenNote({ count }: { count: number }) {
  if (!count) return null;
  return <p data-work-hidden className={NOTE}>{count === 1 ? t("work.hiddenOne") : t("work.hidden", { count })}</p>;
}

export function ElsewhereNote({ count }: { count: number }) {
  if (!count) return null;
  return <p data-work-elsewhere className={NOTE}>{count === 1 ? t("office.elsewhereOne") : t("office.elsewhere", { count })}</p>;
}
