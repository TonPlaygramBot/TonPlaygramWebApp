# Tirana 27 — bounded opaque façade batching (draft)

Candidate based on main `3caf5ed2fa2fe332f9ce4b922b07aaee1f351187`.
No new asset, source calibration, texture, geometry, street placement or license change.

## Implementation
Career's existing `CityRenderer` opts in. Legacy views and per-site inspection keep
their original mesh palette. Within each building, eligible consecutive plain
opaque stock-material meshes share a white standard material and exact Float32
linear source RGB per vertex. Preserve position, normal, UV, triangle order,
first shell, building metadata, special/transparent/weather-responsive materials,
and building-level visibility. Additional CPU/GPU vertex-color storage capped
at 4,000,000 bytes; smaller vertex-cost-per-saved-draw runs first. No material
mutation outside the new merged palette. Two order-sensitive authored façades
(Vila 31 and Moncafe) are excluded because an initial real render showed small
coincident-face ordering differences in background buildings. The previous
same-material shader contracts remain unchanged.

## Evidence
- Stock full catalog: **467 → 340 meshes**, 542,686 triangles unchanged,
  +3,968,316 bytes vertex RGB. Original strict <400 mesh cap now passes.
- Actual Career constructor options: **472 → 358 meshes** (-24.2%), 540,428
  triangles unchanged, +3,915,072 bytes vertex RGB. This is a catalog count,
  not whole-game frame submissions or FPS.
- 15/15 focused Vitest cases after final exclusions, including exact ordered
  geometry/UV/effective RGB hash for every group, shell metadata, disposal,
  civic sightlines and existing façade finish regressions.
- A broader pre-final regression run: 101/105 cases. Four fail in three
  unchanged suites, HousingEntrances/HousingWest/ShopAtlas. The same four
  fail again on the exact baseline source (6/10 pass in these three suites).
- Actual Chromium 140/SwiftShader WebGL fixture, Career façade configuration
  with real CityRelief and shadow passes: **22 paired views** (11 sites,
  day/night), 800x600. After excluding the two order-sensitive façades,
  19 pixels total differ by at most one color-channel step out of 10,560,000
  pixels; no above-2 changes, GL errors or console warnings. Cumulative
  draw submissions across the sampled views 874 → 654 (-25.2%). Cumulative
  submitted triangles 1,064,934 → 1,073,154 (+0.77%) because merged bounding
  boxes sometimes pull otherwise culled pieces into the frustum. This is an
  isolated real layer fixture, not a full gameplay route or physical phone.
  See [actual renders](actual-compare.jpg) and [per-view results](render-qa.json).
- Whole-catalog CLI verifier now reaches an existing, independent catalog
  coverage assertion: missing way 659792494. Both optimized and unoptimized
  current sources skip the same 45 IDs because the current full-catalog
  constructor intentionally excludes neighborhood replacements. None of the
  existing verifier assertions or thresholds were relaxed. Further full
  verifier checks remain blocked; selected-site inspection is unchanged.
- In alternating Node constructor measurements (7 warm repetitions each, forced GC outside timing), median 262.9 → 278.2 ms (+5.8%). This local CPU cost is not S25 startup latency. Raw [timings](construct-timing.jsonl).
- Sparse source typecheck has 1,750 diagnostic output lines both before and after (identical normalized diagnostics; not a passing typecheck). Full build, exact-head CI,
  whole Career entry, S25 FPS/load timings are not verified.

Reproduction: from repo root, install the locked webapp dependencies without
scripts, then run:
```sh
cd webapp
node scripts/verify-tirana-landmark-geometry.mjs
npx vitest run --config vitest.navigation.config.mjs src/games/tirana-city-source/FacadePaletteBatch.navigation.test.ts
cd ..
mkdir -p /tmp/tpg-facade-render
webapp/node_modules/.bin/esbuild docs/tirana-facade-palette/render-fixture.ts --bundle --platform=browser --format=iife --outfile=/tmp/tpg-facade-render/main.js
printf '<!doctype html><html><body style="margin:0"><script src="/main.js"></script></body></html>' > /tmp/tpg-facade-render/index.html
# Use an installed Playwright package and Chromium headless shell.
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs CHROMIUM_BINARY=/absolute/path/to/headless_shell node docs/tirana-facade-palette/render-pairs.mjs
```
The browser fixture deliberately excludes asynchronous asset downloads and
other city/game systems. No claim about the visual fidelity of unmodeled
buildings or a full map. Rollback: revert this candidate or disable the
Career-only `batchOpaquePalette` option. **Keep draft, no deploy** until all
actual production and device gates pass.
