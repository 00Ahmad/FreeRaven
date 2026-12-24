# Feature map
`feature-map.json` is the source of truth: a tree of areas > features > subfeatures, each with `summary`, `entry` (where the user finds it), `files`, `tests`, `qa` checks and `children`. `feature-map.html` is generated: open it straight from disk (no server, no CDN). Search, click a node, tick QA checks; results stay in this browser's localStorage.
`file` entries are an exact path, a folder (`src/x/`, everything below) or a glob (`server/host/cloud-*.ts`; `*` stays in a folder, `**/` crosses folders). Test files are split out automatically.
To update: edit `feature-map.json` (add a node, move a pattern, reword a QA check), then run `node docs/feature-map/build-map.mjs` (`--check` validates only, `--dirs` lists leftover dirs).
The script fails if a pattern matches nothing, or a file under `src/`, `electron/`, `server/` or `shared/` is in no node; put such files in the `unmapped` node until their purpose is known.
Keep summaries to what was read in the code; add "(unverified)" when it was inferred from names.
To QA: open the HTML, pick an area, run each "do X -> expect Y" check, mark pass/fail; the bar per area shows progress.
`Export QA results (JSON)` downloads every check with its status; attach it to a release or PR. `Reset QA` clears saved statuses.
QA keys are `node id + hash of the check text`: rewording a check resets only that check; renaming a node id resets its checks. `template.html` holds the page's markup/CSS/JS; `build-map.mjs` embeds the resolved map into it as `/*__MAP_DATA__*/null`. Needs Node 18+.

## Dependencies ("Depends on" / "Used by")
A node's side panel lists the top 8 nodes it depends on and that use it (counts = file-level import/call edges from a code graph; click to jump). Lists aggregate a node's children and show each counterpart at the sibling level (an area from outside, a sibling feature from inside the same area). They come from `graph-deps.json`; without it the page simply has no Dependencies section.
To regenerate (graphify builds an AST graph, no LLM; run it on a copy so the repo is never touched):
1. `graphify update <copy-of-repo>` (copy the repo without `node_modules`), then `graphify cluster-only <copy-of-repo> --no-viz --no-label`; this writes `<copy-of-repo>/graphify-out/graph.json`.
2. `node docs/feature-map/graph-deps.mjs <copy-of-repo>/graphify-out/graph.json` writes `graph-deps.json` (test files as sources and same-node edges are ignored; a file belongs to the first area that lists it, then to its deepest node).
3. `node docs/feature-map/build-map.mjs` embeds it into `feature-map.html`. Re-run step 2 after moving files between nodes, since counts are per node id.
A node can set `"catchAll": true` to list only files no other node claims (used for `server-core`, `electron-main`, `shared-code`, `server-http`); earlier catch-alls in tree order win over later ones.
