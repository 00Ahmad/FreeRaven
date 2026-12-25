export interface TitledPage { path: string; html: string }

const GENERIC = /^(?:home|home ?page|welcome|index|start|main)$/i;
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", "#39": "'", nbsp: " " };

const words = (raw: string | undefined): string =>
  (raw ?? "").replace(/&(#?\w+);/g, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole).replace(/\s+/g, " ").trim();

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(1).find((value) => value !== undefined);

function metaContent(html: string, name: string): string {
  const tag = (html.match(/<meta\b[^>]*>/gi) ?? []).find((each) => (attribute(each, "property") ?? attribute(each, "name"))?.toLowerCase() === name);
  return words(tag && attribute(tag, "content"));
}

const titleOf = (html: string) => words(/<title\b[^>]*>([^<]*)/i.exec(html)?.[1]);

/** The part of the main page's title that is the site's own name: the one its other pages repeat, else the first that says something. */
function nameInTitle(main: string, others: readonly string[]): string {
  const parts = main.split(/\s+[|·•–—-]\s+|:\s+/).map((part) => part.trim()).filter((part) => part && !GENERIC.test(part));
  const repeats = (part: string) => others.filter((title) => title.includes(part)).length;
  return parts.reduce((best, part) => (repeats(part) > repeats(best) ? part : best), parts[0] ?? "");
}

/** What the site calls itself, or "" when it doesn't say. */
export function siteTitle(pages: readonly TitledPage[]): string {
  const main = pages.find((page) => page.path === "index.html")?.html ?? "";
  return metaContent(main, "og:site_name") || metaContent(main, "application-name")
    || nameInTitle(titleOf(main), pages.filter((page) => page.path !== "index.html").map((page) => titleOf(page.html)));
}
