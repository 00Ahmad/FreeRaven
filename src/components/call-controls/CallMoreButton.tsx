import { useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { CALL_BUTTON } from "./call-controls";

export function CallMoreButton({ settings }: { settings: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  usePopoverDismiss(open, root, () => setOpen(false));
  const label = t("call.live.settings");
  return (
    <span ref={root} className="relative flex shrink-0">
      <button
        ref={button}
        type="button"
        data-call-more=""
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(CALL_BUTTON, open ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink")}
        onClick={() => setOpen((shown) => !shown)}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && <div className="absolute bottom-full end-0 z-40 mb-2">{settings(close)}</div>}
    </span>
  );
}
