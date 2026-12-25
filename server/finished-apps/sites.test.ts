import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PAGE_MAX_BYTES } from "../../shared/published-page.ts";
import { removeTempDir } from "../testing/cleanup.ts";
import { readSite } from "./site-files.ts";
import { findSites, newestSite } from "./site-folders.ts";
import { siteTitle } from "./site-title.ts";

let root = "";
beforeEach(async () => { root = await realpath(mkdtempSync(join(tmpdir(), "fr-finished-sites-"))); });
afterEach(async () => { await removeTempDir(root); });

const write = (files: Record<string, string>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
};
const html = (title: string, body = "") => `<!doctype html><title>${title}</title>${body}`;
const folders = async () => (await findSites(root)).map((project) => project.folder);
const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
const read = async () => { const [project] = await findSites(root); return readSite(newestSite(project!), root); };
const paths = async () => { const site = await read(); return site.ok ? site.site.files.map((file) => file.path) : site.problem; };

describe("where a finished website is", () => {
  it("finds one at the top or further in, and takes its inner pages as part of it", async () => {
    write({ "index.html": html("Top"), "blog/index.html": html("Blog") });
    expect(await folders()).toEqual([root]);
  });

  it("finds each of several, and none in packages, hidden folders or received files", async () => {
    write({ "bakery/index.html": html("Bakery"), "games/runner/index.html": html("Runner"), "node_modules/x/index.html": html("x"), ".claude/index.html": html("x"), "inbox/a/index.html": html("x"), "notes/plan.md": "x" });
    expect((await folders()).sort()).toEqual([join(root, "bakery"), join(root, "games", "runner")]);
  });

  it("opens the built copy of a project whose own page needs building, and none before it is built", async () => {
    write({ "index.html": html("App", `<script type="module" src="/src/main.tsx"></script>`), "src/main.tsx": "" });
    expect(await folders()).toEqual([]);
    write({ "dist/index.html": html("App") });
    const [project] = await findSites(root);
    expect(project!.folder).toBe(root);
    expect(newestSite(project!).folder).toBe(join(root, "dist"));
  });

  it("opens whichever copy was changed last, also when the copy kept its files' old times", async () => {
    write({ "index.html": html("Top") });
    await pause();
    mkdirSync(join(root, "site"));
    copyFileSync(join(root, "index.html"), join(root, "site", "index.html"));
    const newest = async () => newestSite((await findSites(root))[0]!).folder;
    expect(await newest()).toBe(join(root, "site"));
    await pause();
    write({ "assets/fix.css": "a{}" });
    expect(await newest()).toBe(root);
  });

  it("keeps a folder the main page links to as part of the site, also when only that folder changes", async () => {
    write({ "index.html": html("Home", `<a href="app/">Open the app</a><a href='./build/index.html'>Build</a>`), "app/index.html": html("App"), "build/index.html": html("Build") });
    await pause();
    write({ "app/index.html": html("App, fixed"), "build/index.html": html("Build, fixed") });
    expect(await folders()).toEqual([root]);
    expect(await paths()).toEqual(["app/index.html", "build/index.html", "index.html"]);
  });

  it("does not count a team's notes as a change to the site", async () => {
    write({ "index.html": html("Top") });
    const before = newestSite((await findSites(root))[0]!).changedAt;
    await pause();
    write({ "NOTES.md": "x" });
    expect(newestSite((await findSites(root))[0]!).changedAt).toBe(before);
  });
});

describe("what a finished website is made of", () => {
  it("leaves out notes, archives and the copy inside it, and keeps a text the site reads", async () => {
    write({ "site/index.html": html("Top") });
    await pause();
    write({ "BRIEF.md": "x", "story.md": "x", "starcade.zip": "x", "assets/app.js": `fetch("story.md")`, "index.html": html("Top") });
    expect(await paths()).toEqual(["assets/app.js", "index.html", "story.md"]);
  });

  it("has one fingerprint for the same files, wherever they lie", async () => {
    const mark = async () => { const site = await read(); return site.ok && site.site.fingerprint; };
    write({ "a/index.html": html("A") });
    const first = await mark();
    write({ "a/index.html": html("A") });
    expect(await mark()).toBe(first);
    write({ "a/index.html": html("B") });
    expect(await mark()).not.toBe(first);
  });

  it("says why a site can't be shown", async () => {
    write({ "index.html": html("Shop", `<script src="/assets/app.js"></script>`), "assets/app.js": "" });
    expect(await read()).toEqual({ ok: false, problem: "rootLinks", title: "Shop" });
    write({ "index.html": html("Shop", `<a href="//example.com/assets/app.js">x</a><a href="/elsewhere">y</a>`) });
    expect(await read()).toMatchObject({ ok: true });
    write({ "big.png": "x".repeat(PAGE_MAX_BYTES) });
    expect(await read()).toEqual({ ok: false, problem: "tooBig", title: "Shop" });
  });
});

describe("what a website calls itself", () => {
  const title = (main: string, ...others: string[]) => siteTitle([{ path: "index.html", html: main }, ...others.map((other, at) => ({ path: `${at}.html`, html: html(other) }))]);

  it("takes the name it states, else the part of its title that its other pages repeat", () => {
    expect(title(`<title>STARCADE: Five Neon Games</title><meta property="og:site_name" content="STARCADE">`)).toBe("STARCADE");
    expect(title(`<meta content='Joe&#39;s &amp; Co' name='application-name'>`)).toBe("Joe's & Co");
    expect(title(html("Fresh bread daily | Joe’s Bakery"), "Contact | Joe’s Bakery")).toBe("Joe’s Bakery");
    expect(title(html("Home | Bakery"))).toBe("Bakery");
    expect(title(html("Space Runner"))).toBe("Space Runner");
    expect(title("<h1>No title</h1>")).toBe("");
  });
});
