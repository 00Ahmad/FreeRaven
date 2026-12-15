import type { ReactNode } from "react";
import { AppWindowMac, ExternalLink, MessageSquare, Pin, PinOff, RotateCw, X, type LucideIcon } from "lucide-react";

import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { MAX_WEB_PANELS } from "@/lib/web-panels";

export type AppViewerSize = "beside" | "page" | "window";

export interface ViewerPin {
  pin: () => void;
  full: boolean;
}

export interface AppViewerActions {
  version?: ReactNode;
  reload?: () => void;
  goToChat?: () => void;
  openInBrowser?: () => void;
  openWindow?: () => void;
  pin?: ViewerPin;
  unpin?: () => void;
  more?: ReactNode;
  close?: () => void;
}

type ButtonAction = "reload" | "goToChat" | "openInBrowser" | "openWindow";

const BUTTONS: ReadonlyArray<{ action: ButtonAction; label: LocaleKey; Icon: LucideIcon }> = [
  { action: "reload", label: "webPanels.page.reload", Icon: RotateCw },
  { action: "goToChat", label: "localApps.card.goToChat", Icon: MessageSquare },
  { action: "openInBrowser", label: "webPanels.page.openInBrowser", Icon: ExternalLink },
  { action: "openWindow", label: "localApps.card.openWindow", Icon: AppWindowMac },
];
export const VIEWER_CLOSE_LABEL: LocaleKey = "publishedApps.preview.close";

function ViewerButton({ size, label, hint, Icon, disabled, onClick }: {
  size: AppViewerSize; label: string; hint?: string; Icon: LucideIcon; disabled?: boolean; onClick: () => void;
}) {
  if (size === "beside") {
    return (
      <button type="button" className="ui-icon-button shrink-0" aria-label={label} title={hint ?? label} disabled={disabled} onClick={onClick}>
        <Icon size={16} aria-hidden="true" />
      </button>
    );
  }
  return (
    <button type="button" className="ui-button ui-button-md shrink-0" title={hint ?? label} disabled={disabled} onClick={onClick}>
      <Icon size={14} aria-hidden="true" /><span className="max-sm:sr-only">{label}</span>
    </button>
  );
}

/** The viewer's buttons in their one order: version, Reload, Go to chat, Open in browser, Open in its own window, Pin to
 * sidebar or Unpin, More, and Close unless `close` is false (beside the chat the pane header draws Close). */
export function ViewerActions({ size, actions, close = true }: { size: AppViewerSize; actions: AppViewerActions; close?: boolean }) {
  const { pin } = actions;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {actions.version}
      {BUTTONS.map(({ action, label, Icon }) => {
        const run = actions[action];
        return run ? <ViewerButton key={action} size={size} label={t(label)} Icon={Icon} onClick={run} /> : null;
      })}
      {pin && (
        <ViewerButton size={size} label={t("chat.preview.pin")} Icon={Pin} disabled={pin.full} onClick={pin.pin}
          hint={pin.full ? t("chat.preview.pinFull", { max: MAX_WEB_PANELS }) : t("chat.preview.pinHint")} />
      )}
      {actions.unpin && <ViewerButton size={size} label={t("chat.preview.unpin")} Icon={PinOff} onClick={actions.unpin} />}
      {actions.more}
      {close && actions.close && (
        <button type="button" className="ui-icon-button shrink-0" aria-label={t(VIEWER_CLOSE_LABEL)} title={t(VIEWER_CLOSE_LABEL)} onClick={actions.close}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
