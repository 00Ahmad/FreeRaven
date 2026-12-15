import { useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { ScreenToolButton } from "./ScreenToolbar";

export function ScreenToolPopover({ Icon, label, disabled, children }: {
  Icon: LucideIcon;
  label: string;
  disabled: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  usePopoverDismiss(open, root, () => setOpen(false));
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <span ref={root} className="relative flex shrink-0">
      <ScreenToolButton ref={button} Icon={Icon} label={label} disabled={disabled} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => setOpen((shown) => !shown)} />
      {open && !disabled && (
        <div role="dialog" aria-label={label}
          className="absolute start-0 top-full z-30 mt-1.5 w-[280px] max-w-[80vw] rounded-xl border border-hairline bg-panel p-3 text-[13px] text-ink shadow-xl">
          {children(close)}
        </div>
      )}
    </span>
  );
}
