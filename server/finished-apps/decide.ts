import type { PublishedPageCard } from "../../shared/published-page.ts";
import type { PublishedPageRecord } from "../pages/store.ts";
import type { LedgerEntry } from "./ledger.ts";

export type Decision = { do: "add" } | { do: "update"; page: PublishedPageRecord } | { do: "nothing" };

export interface KnownApps {
  entry: LedgerEntry | null;
  pages: readonly PublishedPageRecord[];
  /** Every folder the site could be opened from. */
  folders: readonly string[];
  title: string;
  /** Absent for a site that can't be shown as it is. */
  fingerprint: string | undefined;
  /** The conversations this work ran in, and the page cards shown there. */
  workThreads: ReadonlySet<string>;
  cards: readonly PublishedPageCard[];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The site's own page: the one kept for it, else one a bot published from its folder or under its name in this work. */
function pageOf({ entry, pages, folders, title, workThreads }: KnownApps): PublishedPageRecord | undefined {
  return pages.find((page) => page.pageId === entry?.pageId)
    ?? pages.find((page) => folders.includes(page.source))
    ?? pages.find((page) => sameName(page.title, title) && page.cards.some((card) => workThreads.has(card.threadId)));
}

/** A page the person put online, or one that keeps itself up to date, is never touched; one they removed stays removed. */
export function decide(known: KnownApps): Decision {
  const page = pageOf(known);
  if (page) {
    if (page.visibility !== "owner" || page.live) return { do: "nothing" };
    return page.pageId === known.entry?.pageId && known.entry.fingerprint === known.fingerprint ? { do: "nothing" } : { do: "update", page };
  }
  const removed = known.entry?.pageId !== undefined || known.cards.some((card) => card.state === "unpublished" && sameName(card.title, known.title));
  return { do: removed ? "nothing" : "add" };
}
