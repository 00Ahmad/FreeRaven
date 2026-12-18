import { createRoot, type Root } from "react-dom/client";
import { SetupMark } from "@/components/onboarding/setup-look";
import { t } from "@/lib/i18n";
import { WIZ_SUB, WIZ_TITLE } from "./wizard-ui";

/** The longest the cover stays when nothing ends it. */
export const COVER_LIMIT_MS = 25_000;

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let watcher: MutationObserver | null = null;
let limit: ReturnType<typeof setTimeout> | null = null;

/** Takes the cover away. */
export function dropOpeningCover(): void {
  watcher?.disconnect();
  watcher = null;
  if (limit) clearTimeout(limit);
  limit = null;
  const gone = root;
  const where = host;
  root = null;
  host = null;
  if (gone) queueMicrotask(() => { gone.unmount(); where?.remove(); });
}

/** A plain wizard-styled splash over the whole page: while a new office's server starts and signs in, neither the office
 * before it, a sign-in page, nor a half-loaded chat shows. It goes when the setup wizard is on screen. */
export function showOpeningCover(): void {
  if (host) return;
  host = document.createElement("div");
  host.setAttribute("data-opening-cover", "");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483000";
  document.body.appendChild(host);
  root = createRoot(host);
  root.render(
    <div className="flex h-full w-full flex-col items-center justify-center bg-app text-ink" role="status" aria-busy="true">
      <div className="wiz-breathe"><SetupMark /></div>
      <h1 className={`${WIZ_TITLE} mt-8`}>{t("setupWizard.start.title")}</h1>
      <p className={`${WIZ_SUB} h-6`}>{t("setupWizard.start.waiting")}</p>
    </div>,
  );
  watcher = new MutationObserver(() => { if (document.querySelector("[data-setup-wizard]")) dropOpeningCover(); });
  watcher.observe(document.documentElement, { childList: true, subtree: true });
  limit = setTimeout(dropOpeningCover, COVER_LIMIT_MS);
}

/** Wires the cover for this page: up from the first paint when this page is a new office whose setup has not finished,
 * and up while main opens one in this window (and down again if it did not open). Absent bridges do nothing. */
export async function mountOpeningCover(): Promise<void> {
  const local = window.ogb?.workspaces?.local;
  if (!local) return;
  try { window.ogb?.workspaces?.onOpening?.((on) => (on ? showOpeningCover() : dropOpeningCover())); } catch { /* an older app */ }
  try {
    const here = await local.thisOne?.();
    if (here?.fresh === true) showOpeningCover();
  } catch { /* no cover */ }
}
