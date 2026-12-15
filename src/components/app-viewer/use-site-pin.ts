import { useMemo } from "react";

import { useAdvancedMode } from "@/lib/interface-mode";
import { findPinnedSite, pinnableSite, withSitePinned, withSiteUnpinned } from "@/lib/site-pin";
import { latestWebPanels, setWebPanels, useWebPanels } from "@/lib/web-panel-preferences";
import { MAX_WEB_PANELS } from "@/lib/web-panels";
import type { AppViewerActions } from "./ViewerActions";

/** Pin to sidebar, or Unpin, for a site the viewer shows: pinned pages show in Advanced mode, so the buttons do too. */
export function useSitePin(url: string, title: string): Pick<AppViewerActions, "pin" | "unpin"> {
  const advanced = useAdvancedMode();
  const panels = useWebPanels();
  const site = useMemo(() => pinnableSite(url, title, window.location.origin), [url, title]);
  if (!advanced || !site) return {};
  if (findPinnedSite(panels, site.url)) return { unpin: () => setWebPanels(withSiteUnpinned(latestWebPanels(), site.url)) };
  return { pin: { full: panels.length >= MAX_WEB_PANELS, pin: () => setWebPanels(withSitePinned(latestWebPanels(), site)) } };
}
