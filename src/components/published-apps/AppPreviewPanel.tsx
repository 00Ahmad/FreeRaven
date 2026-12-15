import { useEffect, useRef, useState } from "react";

import { openExternalLink } from "@/lib/app-links";
import { closeAppPreview, useAppPreview } from "@/lib/app-preview";
import { t } from "@/lib/i18n";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { PANEL_MIN_WIDTH, useComputerPanelResize } from "../computer-panel-resize";
import { SiteFrame } from "../lazy-views";
import { AppViewerHeader } from "../app-viewer/AppViewerHeader";
import { useSitePin } from "../app-viewer/use-site-pin";
import { BesideAside } from "../beside-pane/BesideAside";

/** The published app a card's Preview or a link in a message opened, beside the conversation where the Computer panel
 * sits. One panel has that side at a time: it gives way when another one opens. */
export function AppPreviewPanel() {
  const preview = useAppPreview();
  const { otherPanel, activeView } = useStoreSelector((s) => ({
    otherPanel: s.computerOpen || s.settingsOpen || s.inspectorOpen || s.activityOpen,
    activeView: s.activeView,
  }), sameFields);
  const hadOtherPanel = useRef(otherPanel);
  useEffect(() => {
    if (otherPanel && !hadOtherPanel.current) closeAppPreview();
    hadOtherPanel.current = otherPanel;
  }, [otherPanel]);
  if (!preview || otherPanel || activeView !== "chat") return null;
  return <PreviewPanel key={preview.url} url={preview.url} title={preview.title} loginOnly={preview.loginOnly === true} />;
}

function PreviewPanel({ url, title, loginOnly }: { url: string; title: string; loginOnly: boolean }) {
  const { panelWidth, maxWidth, separatorRef, separatorWidth, onSeparatorKeyDown, onResizeStart, onResizeMove, onResizeEnd } = useComputerPanelResize();
  const [attempt, setAttempt] = useState(0);
  const [dragging, setDragging] = useState(false);
  const pin = useSitePin(url, title);
  return (
    <BesideAside aria-label={t("publishedApps.preview.aria", { name: title })} data-app-preview={url}
      style={{ width: panelWidth, ["--side-panel-w" as string]: `${panelWidth}px` }} className="relative max-md:w-full!">
      <div
        ref={separatorRef}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("computer.resizeAria")}
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={maxWidth}
        aria-valuenow={separatorWidth ?? undefined}
        tabIndex={0}
        onKeyDown={onSeparatorKeyDown}
        onPointerDown={(event) => { setDragging(true); onResizeStart(event); }}
        onPointerMove={onResizeMove}
        onPointerUp={(event) => { setDragging(false); onResizeEnd(event); }}
        onPointerCancel={(event) => { setDragging(false); onResizeEnd(event); }}
        className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize hover:bg-accent/40 focus-visible:bg-accent/60 max-md:hidden"
      />
      <AppViewerHeader size="beside" title={title} subtitle={new URL(url).host}
        actions={{ reload: () => setAttempt((n) => n + 1), openInBrowser: () => void openExternalLink(url).catch(() => undefined), ...pin, close: closeAppPreview }} />
      {/* A cross-origin frame swallows the pointer, so the resize drag would stop the moment it crossed the site. */}
      <div className={dragging ? "pointer-events-none flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-1 flex-col"}>
        <SiteFrame url={url} title={title} loginOnly={loginOnly} attempt={attempt} />
      </div>
    </BesideAside>
  );
}
