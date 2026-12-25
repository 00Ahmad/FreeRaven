import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PageBundleError, readPageBundle, type PageFile } from "../pages/bundle.ts";
import { isNote, type SiteFolder } from "./site-folders.ts";
import { siteTitle } from "./site-title.ts";

/** Why a finished site can't be shown from Published apps as it is. */
export type SiteProblem = "tooBig" | "rootLinks";
export interface Site { source: string; title: string; files: PageFile[]; fingerprint: string }
export type SiteRead = { ok: true; site: Site } | { ok: false; problem: SiteProblem; title: string };

const isPage = (path: string) => /\.html?$/i.test(path);
const textOf = (file: PageFile) => file.data.toString("utf8");

/** A team's notes stay out; one the site itself names is part of it. */
function withoutNotes(files: readonly PageFile[]): PageFile[] {
  const notes = files.filter((file) => isNote(file.path));
  if (!notes.length) return [...files];
  const code = files.filter((file) => /\.(?:html?|m?js|json)$/i.test(file.path)).map(textOf);
  const named = (note: PageFile) => code.some((text) => text.includes(note.path));
  return files.filter((file) => !isNote(file.path) || named(file));
}

/** An app opens under a path of its own, where a link from the top of the address misses its files. */
function linksFromRoot(files: readonly PageFile[]): boolean {
  const paths = new Set(files.map((file) => file.path));
  return files.filter((file) => isPage(file.path)).some((file) =>
    [...textOf(file).matchAll(/\b(?:src|href)\s*=\s*["']?\/([^/"'\s>?#][^"'\s>?#]*)/gi)].some(([, path]) => paths.has(path!)));
}

function fingerprintOf(files: readonly PageFile[]): string {
  const hash = createHash("sha256");
  for (const file of files) hash.update(`${file.path}\0${file.data.byteLength}\0`).update(file.data);
  return hash.digest("hex");
}

const pagesIn = (files: readonly PageFile[]) => files.filter((file) => isPage(file.path)).map((file) => ({ path: file.path, html: textOf(file) }));

export async function readSite(site: SiteFolder, root: string): Promise<SiteRead> {
  try {
    const bundle = await readPageBundle(site.folder, [root], undefined, { leaveOut: site.copies });
    const files = withoutNotes(bundle.files);
    const title = siteTitle(pagesIn(files));
    if (linksFromRoot(files)) return { ok: false, problem: "rootLinks", title };
    return { ok: true, site: { source: bundle.source, title, files, fingerprint: fingerprintOf(files) } };
  } catch (error) {
    if (error instanceof PageBundleError && error.status === 413) {
      const main = await readFile(join(site.folder, "index.html"), "utf8");
      return { ok: false, problem: "tooBig", title: siteTitle([{ path: "index.html", html: main }]) };
    }
    throw error;
  }
}
