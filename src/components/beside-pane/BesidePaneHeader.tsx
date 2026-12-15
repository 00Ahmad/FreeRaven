import type { ReactNode, Ref } from "react";
import { AppWindowMac, ChevronLeft, X } from "lucide-react";

import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** The one header every pane beside the chat shares: Back to what was there before, the title, "Open in its own
 * window" where the thing can have one, its own actions, and Close. `heading` replaces the plain title and subtitle for
 * a pane whose title is richer (a room thread's people and status). `headerRef`: the element a viewer fills with its own
 * controls (media). */
export interface BesidePaneHeaderProps {
  title?: string;
  subtitle?: string;
  heading?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  backData?: { [attribute: `data-${string}`]: string };
  onOpenWindow?: () => void;
  actions?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  closeRef?: Ref<HTMLButtonElement>;
  headerRef?: Ref<HTMLElement>;
  className?: string;
  children?: ReactNode;
}

export function BesidePaneHeader({
  title, subtitle, heading, onBack, backLabel, backData, onOpenWindow, actions, onClose, closeLabel, closeRef, headerRef, className, children,
}: BesidePaneHeaderProps) {
  const { dragProps, noDragStyle } = useCaptionChrome();
  const openWindow = t("localApps.card.openWindow");
  return (
    <header {...dragProps} ref={headerRef} data-beside-pane-header="" className={cn("flex shrink-0 items-center gap-1 py-2.5 ps-3 pe-3", className)}>
      {onBack && backLabel && (
        <button type="button" data-beside-back="" {...backData} aria-label={backLabel} title={backLabel} style={noDragStyle}
          className="ui-icon-button shrink-0" onClick={onBack}>
          <ChevronLeft size={16} aria-hidden="true" className="rtl:-scale-x-100" />
        </button>
      )}
      {heading ?? (title !== undefined && (
        <div className="min-w-0 flex-1 ps-1">
          <h2 dir="auto" title={title} className="truncate text-[17px] font-semibold leading-[22px] text-ink">{title}</h2>
          {subtitle && <p dir="auto" title={subtitle} className="truncate text-[12px] leading-4 text-ink-secondary">{subtitle}</p>}
        </div>
      ))}
      {children}
      {actions && <span style={noDragStyle} className="flex shrink-0 items-center gap-1">{actions}</span>}
      {onOpenWindow && (
        <button type="button" aria-label={openWindow} title={openWindow} style={noDragStyle} className="ui-icon-button shrink-0" onClick={onOpenWindow}>
          <AppWindowMac size={16} aria-hidden="true" />
        </button>
      )}
      {onClose && closeLabel && (
        <button ref={closeRef} type="button" data-beside-close="" aria-label={closeLabel} title={closeLabel} style={noDragStyle}
          className="ui-icon-button shrink-0" onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}
