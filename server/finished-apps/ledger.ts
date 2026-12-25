import { readFileSync } from "node:fs";
import { writeFileAtomic } from "../atomic.ts";
import type { SiteProblem } from "./site-files.ts";

/** What became of one finished site. An entry whose page is gone means the person removed the app. */
export interface LedgerEntry {
  botId: string;
  /** The folder the site is made in. */
  project: string;
  pageId?: string;
  fingerprint?: string;
  /** The problem the person was already told about. */
  told?: SiteProblem;
}

const MAX_ENTRIES = 2_000;

function read(file: string): LedgerEntry[] {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { version?: unknown; apps?: unknown };
    return parsed.version === 1 && Array.isArray(parsed.apps)
      ? parsed.apps.filter((entry): entry is LedgerEntry => typeof entry?.botId === "string" && typeof entry.project === "string") : [];
  } catch {
    return [];
  }
}

export type FinishedAppsLedger = ReturnType<typeof createLedger>;

export function createLedger(file: string) {
  let entries = read(file);
  const same = (a: Pick<LedgerEntry, "botId" | "project">) => (b: LedgerEntry) => a.botId === b.botId && a.project === b.project;
  return {
    get: (botId: string, project: string): LedgerEntry | null => entries.find(same({ botId, project })) ?? null,
    put(entry: LedgerEntry): void {
      const others = entries.filter((each) => !same(entry)(each));
      entries = [...others, entry].slice(-MAX_ENTRIES);
      writeFileAtomic(file, JSON.stringify({ version: 1, apps: entries }), { mode: 0o600 });
    },
  };
}
