import type { Dirent } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { PAGE_FILE_EXTENSIONS } from "../../shared/published-page.ts";
import { INBOX_FOLDER } from "../host/handoff-inbox.ts";

const OUTPUT_FOLDERS: ReadonlySet<string> = new Set(["dist", "build", "out", "site", "_site", "www", "public"]);
const SOURCE_FOLDERS: ReadonlySet<string> = new Set(["src"]);
const SKIPPED_FOLDERS: ReadonlySet<string> = new Set(["node_modules", "__pycache__", INBOX_FOLDER]);
const MAX_DEPTH = 3;
const MAX_FOLDERS_READ = 1_000;

/** One folder a browser could open the site from. */
export interface SiteFolder {
  folder: string;
  /** Other copies of the same site inside it, by folder name. */
  copies: readonly string[];
  /** Where a build puts its result. */
  output: boolean;
  changedAt: number;
}

/** One website: the folder it is made in, and each folder it could be opened from. */
export interface SiteProject {
  folder: string;
  sites: SiteFolder[];
}

/** A page that still needs building opens blank in a browser. */
const NEEDS_BUILD = /<script\b[^>]*\bsrc\s*=\s*["']?[^"'\s>]+\.(?:tsx?|jsx|vue|svelte)\b|%PUBLIC_URL%/i;

const folderNames = (entries: readonly Dirent[]) =>
  entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && !SKIPPED_FOLDERS.has(entry.name)).map((entry) => entry.name);

/** The folder's main page, or null when a browser can't open it as it is. */
async function mainPage(folder: string): Promise<string | null> {
  const html = await readFile(join(folder, "index.html"), "utf8").catch(() => null);
  return html !== null && !NEEDS_BUILD.test(html) ? html : null;
}

/** A folder the main page uses is part of the site, not another copy of it. */
const uses = (page: string, folder: string) => ["\"", "'", "(", "="].some((before) => page.includes(`${before}${folder}/`) || page.includes(`${before}./${folder}/`));

export const isNote = (path: string) => extname(path).toLowerCase() === ".md";
const isSiteFile = (name: string) => PAGE_FILE_EXTENSIONS.has(extname(name).slice(1).toLowerCase()) && !isNote(name);

/** Every website under `root`, the newest first. */
export async function findSites(root: string): Promise<SiteProject[]> {
  let left = MAX_FOLDERS_READ;
  const entriesOf = async (folder: string): Promise<Dirent[]> => (left-- > 0 ? readdir(folder, { withFileTypes: true }).catch(() => []) : []);

  /** A copied file keeps its old modified time, and on Windows its change time too: only its creation time is new. */
  const changedAt = async (folder: string, copies: readonly string[]): Promise<number> => {
    const entries = await entriesOf(folder);
    const files = await Promise.all(entries.filter((entry) => entry.isFile() && isSiteFile(entry.name))
      .map((entry) => stat(join(folder, entry.name)).then((info) => Math.max(info.mtimeMs, info.ctimeMs, info.birthtimeMs), () => 0)));
    const inside: number[] = [];
    for (const name of folderNames(entries)) if (!copies.includes(name)) inside.push(await changedAt(join(folder, name), []));
    return Math.max(0, ...files, ...inside);
  };

  const projects: SiteProject[] = [];
  const look = async (folder: string, depth: number): Promise<void> => {
    const names = folderNames(await entriesOf(folder));
    const main = await mainPage(folder);
    const copies: string[] = [];
    for (const name of names) {
      const known = OUTPUT_FOLDERS.has(name) || SOURCE_FOLDERS.has(name);
      if (known && !(main !== null && uses(main, name)) && await mainPage(join(folder, name)) !== null) copies.push(name);
    }
    const sites: SiteFolder[] = [];
    if (main !== null) sites.push({ folder, copies, output: false, changedAt: await changedAt(folder, copies) });
    for (const name of copies) sites.push({ folder: join(folder, name), copies: [], output: OUTPUT_FOLDERS.has(name), changedAt: await changedAt(join(folder, name), []) });
    if (sites.length) projects.push({ folder, sites });
    if (main !== null || depth === MAX_DEPTH) return;
    for (const name of names) if (!copies.includes(name)) await look(join(folder, name), depth + 1);
  };
  await look(root, 0);
  return projects.sort((a, b) => newestSite(b).changedAt - newestSite(a).changedAt);
}

/** The copy worked on last; between equals, the built one. */
export function newestSite({ sites }: SiteProject): SiteFolder {
  return sites.reduce((best, site) => site.changedAt > best.changedAt || (site.changedAt === best.changedAt && site.output && !best.output) ? site : best);
}
