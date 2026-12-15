import { ownerPageId } from "./app-links";
import { MAX_WEB_PANELS, newWebPanelId, pinnedPageName, validateWebPanel, type WebPanel } from "./web-panels";

export interface PinnableSite {
  name: string;
  url: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

/** The pinned web page a site would be, or null when a pinned page can't show it: an owner-only page needs a one-time
 * code a pinned page's frame never gets, and the app's own address is never framed. */
export function pinnableSite(url: string, title: string, appOrigin: string): PinnableSite | null {
  if (ownerPageId(url) !== undefined) return null;
  const check = validateWebPanel({ name: pinnedPageName(title) || pinnedPageName(hostOf(url)), url }, appOrigin);
  return check.ok ? { name: check.name, url: check.url } : null;
}

export function findPinnedSite(panels: readonly WebPanel[], url: string): WebPanel | undefined {
  return panels.find((panel) => panel.url === url);
}

/** The list with the site pinned; unchanged when it already is or the list is full. */
export function withSitePinned(panels: readonly WebPanel[], site: PinnableSite): readonly WebPanel[] {
  if (findPinnedSite(panels, site.url) || panels.length >= MAX_WEB_PANELS) return panels;
  return [...panels, { id: newWebPanelId(panels), name: site.name, url: site.url }];
}

export function withSiteUnpinned(panels: readonly WebPanel[], url: string): readonly WebPanel[] {
  return panels.filter((panel) => panel.url !== url);
}
