#!/usr/bin/env node
// Validates docs/feature-map/feature-map.json against the working tree and regenerates feature-map.html from template.html.
//   node docs/feature-map/build-map.mjs            validate + write feature-map.html
//   node docs/feature-map/build-map.mjs --check    validate only (exit 1 on errors)
// A node may set "catchAll": true to list only files no other node claims. If graph-deps.json exists (graph-deps.mjs) it is embedded for the Depends on / Used by lists.
// File entries in the JSON are: an exact path, a directory ("src/x/", covers everything below it) or a glob
// ("server/routes/inbox*.ts"; `*` stays inside one folder, `**/` crosses folders). Test files are recognised by name/folder
// and shown separately; `tests` holds extra patterns. Read-only on the repo: it only writes feature-map.html.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "../..");
const TOP_DIRS = ["src", "electron", "server", "shared", "packages", "companion", "relay", "apps", "connector", "cloudflare", "scripts", "evals", "skills", "deploy", "build", "third_party", "announcements", "public", "docs"];
const SKIP = new Set(["node_modules", ".git", "target", ".wrangler", "coverage", "__pycache__", ".next", ".turbo", "feature-map"]);
const SKIP_PREFIX = ["dist"];
const CHECKED = ["src/", "electron/", "server/", "shared/"]; // folders whose unreferenced files are flagged

export function walk() {
  const out = [];
  const visit = (abs, rel) => {
    for (const name of readdirSync(abs)) {
      if (SKIP.has(name) || SKIP_PREFIX.some((p) => name.startsWith(p) && rel !== "")) continue;
      const a = join(abs, name), r = rel ? `${rel}/${name}` : name;
      let st; try { st = statSync(a); } catch { continue; }
      if (st.isDirectory()) visit(a, r); else out.push(r);
    }
  };
  for (const d of TOP_DIRS) if (existsSync(join(ROOT, d))) visit(join(ROOT, d), d);
  for (const name of readdirSync(ROOT)) { // loose files at the repo root (logs and build info are generated)
    if (/\.(log|tsbuildinfo)$/.test(name)) continue;
    try { if (statSync(join(ROOT, name)).isFile()) out.push(name); } catch { /* ignore */ }
  }
  return out.sort();
}

export const isTest = (p) => /\.(test|node-test|spec|e2e)\.[^/]+$/.test(p) || /(^|\/)(test|tests|testing|__tests__|fixtures|e2e|evals)\//.test(p) || /(^|\/)verify-[^/]+$/.test(p);

function globToRegex(g) {
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") { if (g[i + 2] === "/") { re += "(?:.*/)?"; i += 2; } else { re += ".*"; i += 1; } } else re += "[^/]*";
    } else if (c === "?") re += "[^/]"; else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

export function expand(pattern, all) {
  if (pattern.endsWith("/")) return all.filter((p) => p.startsWith(pattern));
  if (!/[*?]/.test(pattern)) return all.filter((p) => p === pattern);
  const re = globToRegex(pattern);
  return all.filter((p) => re.test(p));
}

function flatten(node, fn, parent = null) { fn(node, parent); for (const c of node.children || []) flatten(c, fn, node); }

export function run({ write = true } = {}) {
  const errors = [], warnings = [];
  const mapPath = join(HERE, "feature-map.json");
  const data = JSON.parse(readFileSync(mapPath, "utf8"));
  const all = walk();
  const ids = new Set();
  const covered = new Set();           // by any node except Unmapped
  const coveredByUnmapped = new Set();
  let nodes = 0;
  const idxOf = new Map(); const paths = [];
  const idx = (p) => { let i = idxOf.get(p); if (i === undefined) { i = paths.length; paths.push(p); idxOf.set(p, i); } return i; };

  const prep = (node) => {
    nodes++;
    for (const k of ["id", "name", "kind", "summary"]) if (!node[k]) errors.push(`node ${node.id || node.name}: missing ${k}`);
    if (ids.has(node.id)) errors.push(`duplicate id ${node.id}`); ids.add(node.id);
    if (!["area", "feature", "subfeature"].includes(node.kind)) errors.push(`${node.id}: bad kind ${node.kind}`);
    if (!Array.isArray(node.qa) || (node.qa.length < 3 && node.id !== "unmapped") || node.qa.length > 6) warnings.push(`${node.id}: expected 3-6 qa checks (has ${node.qa?.length ?? 0})`);
    const srcSet = new Set(), testSet = new Set();
    for (const [list, label] of [[node.files || [], "files"], [node.tests || [], "tests"]]) {
      for (const pat of list) {
        const hit = expand(pat, all);
        if (hit.length === 0) { errors.push(`${node.id}: ${label} entry matches nothing: ${pat}`); continue; }
        for (const p of hit) {
          (node.id === "unmapped" ? coveredByUnmapped : covered).add(p);
          (label === "tests" || isTest(p) ? testSet : srcSet).add(p);
        }
      }
    }
    node._src = srcSet; node._tst = testSet;
    for (const c of node.children || []) prep(c);
  };
  for (const a of data.areas) prep(a);
  // "catchAll" nodes list only the files no other (non-unmapped) node claims, so a broad catch-all does not repeat its siblings' files.
  const claimedBy = new Set(); // files listed by a non-catchAll, non-unmapped node
  const eachNode = (n, fn) => { fn(n); for (const c of n.children || []) eachNode(c, fn); };
  for (const a of data.areas) eachNode(a, (n) => { if (n.catchAll || n.id === "unmapped") return; for (const f of n._src) claimedBy.add(f); for (const f of n._tst) claimedBy.add(f); });
  for (const a of data.areas) eachNode(a, (n) => {
    if (n.catchAll) { // earlier catch-alls (tree order) win over later ones
      for (const f of [...n._src]) if (claimedBy.has(f)) n._src.delete(f);
      for (const f of [...n._tst]) if (claimedBy.has(f)) n._tst.delete(f);
      for (const f of n._src) claimedBy.add(f); for (const f of n._tst) claimedBy.add(f);
    }
    n._files = [...n._src].sort().map(idx); n._tests = [...n._tst].sort().map(idx);
  });

  const unref = all.filter((p) => !covered.has(p) && !coveredByUnmapped.has(p));
  const onlyUnmapped = all.filter((p) => !covered.has(p) && coveredByUnmapped.has(p));
  const flagged = unref.filter((p) => CHECKED.some((c) => p.startsWith(c)));
  for (const p of flagged) errors.push(`not referenced by any node: ${p}`);
  const dirsOf = (list) => [...new Set(list.filter((p) => !isTest(p)).map((p) => p.split("/").slice(0, -1).join("/") || "."))].sort();
  const stats = { nodes, filesInTree: all.length, mapped: covered.size, unmappedFiles: onlyUnmapped.length, unreferencedOutsideChecked: unref.length - flagged.length, unreferencedDirs: dirsOf(unref), unmappedDirs: dirsOf(onlyUnmapped) };

  if (write && errors.length === 0) {
    const strip = (n) => ({ id: n.id, name: n.name, kind: n.kind, summary: n.summary, entry: n.entry ?? null, owner_hint: n.owner_hint ?? null, qa: n.qa || [], files: n._files, tests: n._tests, patterns: n.files || [], children: (n.children || []).map(strip) });
    let deps = null; // optional graph-deps.json (see graph-deps.mjs); the page works without it
    try { deps = JSON.parse(readFileSync(join(HERE, "graph-deps.json"), "utf8")); } catch { /* absent or unreadable: no dependency lists */ }
    const payload = { title: data.title, generated: new Date().toISOString(), branch: data.branch ?? null, paths, deps: deps && deps.deps ? { deps: deps.deps, note: deps.note || "", by: deps.generatedBy || "" } : null, areas: data.areas.map(strip) };
    const json = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const tpl = readFileSync(join(HERE, "template.html"), "utf8");
    if (!tpl.includes("/*__MAP_DATA__*/")) errors.push("template.html lacks the /*__MAP_DATA__*/ marker");
    else writeFileSync(join(HERE, "feature-map.html"), tpl.replace("/*__MAP_DATA__*/null", () => json));
  }
  return { errors, warnings, stats, data, paths };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, warnings, stats } = run({ write: !process.argv.includes("--check") });
  for (const w of warnings) console.warn("warn:", w);
  for (const e of errors.slice(0, 200)) console.error("ERROR:", e);
  if (errors.length > 200) console.error(`... ${errors.length - 200} more errors`);
  console.log(JSON.stringify({ ...stats, unreferencedDirs: stats.unreferencedDirs.length, unmappedDirs: stats.unmappedDirs.length, errors: errors.length, warnings: warnings.length }));
  if (process.argv.includes("--dirs")) { console.log("unreferenced dirs:\n" + stats.unreferencedDirs.join("\n")); console.log("unmapped dirs:\n" + stats.unmappedDirs.join("\n")); }
  process.exit(errors.length ? 1 : 0);
}
