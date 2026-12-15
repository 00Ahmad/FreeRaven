import { useEffect } from "react";
import { X } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { SETUP_ACTIONS, SETUP_BODY, SETUP_BUTTON, SETUP_DIALOG, SETUP_TITLE } from "./onboarding/setup-look";
import { markAdvancedBackSeen, markNewLookSeen } from "@/lib/new-look";
import { markSimpleModePromptSeen } from "@/lib/simple-mode-prompt";

export const NEW_LOOK_NOTICE = "[data-new-look-notice]";
const TITLE = "new-look-notice-title";

export function reportNewLook(action: "shown" | "closed", back = false): void {
  if (back) track("advanced_back_notice", { action });
  else track("new_look_notice", { action });
}

/** Once, where Advanced mode was on before Simple became the only mode; with back, once where that browser was put back on
 * Advanced, saying where the switch is, in the Simple mode popup's place for good. Done, ×, Escape and a click outside close
 * it for good. */
export function NewLookNotice({ onClose, back = false }: { onClose: () => void; back?: boolean }) {
  const close = () => {
    reportNewLook("closed", back);
    if (back) {
      markAdvancedBackSeen();
      markSimpleModePromptSeen();
    } else markNewLookSeen();
    onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.getElementById(TITLE)?.focus();
    return () => {
      if (opener?.isConnected && opener !== document.body) opener.focus();
    };
  }, []);
  // Focus stays inside while it is open; Escape closes it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const root = document.querySelector<HTMLElement>(NEW_LOOK_NOTICE);
      if (!root) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = [...root.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (!controls.length) return;
      event.preventDefault();
      const at = controls.indexOf(document.activeElement as HTMLElement), step = event.shiftKey ? -1 : 1;
      controls[at === -1 ? (step > 0 ? 0 : controls.length - 1) : (at + step + controls.length) % controls.length]!.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div className="ui-scrim ui-scrim-light fixed inset-0 z-50 flex items-center justify-center p-4 motion-reduce:animate-none"
      onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={TITLE} aria-describedby="new-look-notice-body" data-new-look-notice="" data-advanced-back={back ? "" : undefined}
        className={SETUP_DIALOG}>
        {/* Focus lands on the title, which is no control: it shows no ring. */}
        <h2 id={TITLE} tabIndex={-1} className={cn(SETUP_TITLE, "px-8 text-center outline-none!")}>
          {back ? t("advancedBack.title") : t("newLook.title")}
        </h2>
        <p id="new-look-notice-body" className={cn(SETUP_BODY, "mt-2 text-center")}>{back ? t("advancedBack.body") : t("newLook.body")}</p>
        <div className={cn(SETUP_ACTIONS, "mt-6")}>
          <button type="button" data-primary="" onClick={close} className={SETUP_BUTTON}>
            {t("common.done")}
          </button>
        </div>
        <button type="button" onClick={close} aria-label={t("common.close")} className="ui-icon-button absolute end-3 top-3"><X size={16} /></button>
      </div>
    </div>
  );
}
