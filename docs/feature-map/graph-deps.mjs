#!/usr/bin/env node
// Builds graph-deps.json (node-to-node dependency counts) from a graphify graph.json and feature-map.json.
//   node docs/feature-map/graph-deps.mjs <path/to/graphify-out/graph.json>
// Counts file-level import/call-type edges (relation matches import|call|uses|extends) between the files two feature-map nodes own.
// Edges whose source file is a test file are ignored, so are edges inside one node and edges to/from files no node owns.
// A file is owned by one node: the first top-level area (map order) that lists it, then the deepest node of that area that lists it.
// "catchAll" nodes only own what nothing else claims (see build-map.mjs). Output: { deps: { fromNodeId: { toNodeId: count } } }.
// The graph is read from a copy of the repo (graphify never touches the repo itself); paths in it are relative to that copy.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { run, isTest } from "./build-map.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const graphPath = process.argv[2];
if (!graphPath) { console.error("usage: node docs/feature-map/graph-deps.mjs <graph.json>"); process.exit(2); }

const { errors, data, paths } = run({ write: false });
if (errors.length) { console.error("feature-map has errors; run build-map.mjs --check first"); process.exit(1); }

const norm = (p) => (p || "").replace(/\\/g, "/").replace(/^\.\//, "");
const areaOf = new Map(), owner = new Map(), names = new Map();
const each = (n, fn) => { fn(n); for (const c of n.children || []) each(c, fn); };
for (const a of data.areas) each(a, (n) => { names.set(n.id, n.name); for (const i of [...n._files, ...n._tests]) if (!areaOf.has(i)) areaOf.set(i, a.id); });
for (const a of data.areas) each(a, (n) => { for (const i of n._files) if (areaOf.get(i) === a.id) owner.set(norm(paths[i]), n.id); });
// tests of a node count as owned too when no source claims them (only matters for targets; sources that are tests are skipped)
const g = JSON.parse(readFileSync(resolve(graphPath), "utf8"));
const fileOf = new Map(g.nodes.map((n) => [n.id, norm(n.source_file)]));
const pair = new Map();
let edges = 0, cross = 0, skippedTests = 0, unowned = 0;
for (const e of g.links || g.edges || []) {
  if (!/import|call|uses|extends/.test(e.relation || "")) continue;
  const sf = norm(e.source_file), tf = fileOf.get(e.target);
  if (!sf || !tf || sf === tf) continue;
  edges++;
  if (isTest(sf)) { skippedTests++; continue; }
  const a = owner.get(sf), b = owner.get(tf);
  if (!a || !b) { unowned++; continue; }
  if (a === b) continue;
  cross++; const k = a + "\t" + b; pair.set(k, (pair.get(k) || 0) + 1);
}
const deps = {};
for (const [k, v] of pair) { const [a, b] = k.split("\t"); (deps[a] ??= {})[b] = v; }
const out = { generatedBy: "graphify (AST graph, no LLM) + graph-deps.mjs", note: "counts = file-level import/call edges between the files each node owns; test files as sources and same-node edges are ignored", deps };
writeFileSync(join(HERE, "graph-deps.json"), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify({ edges, crossNode: cross, skippedTestSources: skippedTests, edgesWithUnownedFile: unowned, pairs: pair.size }));
[...pair].sort((x, y) => y[1] - x[1]).slice(0, 10).forEach(([k, v]) => { const [a, b] = k.split("\t"); console.log(`${v}\t${a} -> ${b}`); });
