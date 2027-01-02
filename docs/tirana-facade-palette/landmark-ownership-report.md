# Follow-up: landmark coverage across the actual geometry owners

The old CLI required all 83 IDs to be present as direct ReferenceFacades
groups even after the runtime correctly moved neighborhood shells to
MappedNeighbourhood. This conflated the selected-site inspector with
the current world and would encourage duplicate geometry. No production
runtime or source data is changed by this follow-up.

The new check independently resolves each expected owner from the exact
current shared map, source rows and dedicated profile registry. It asserts
a single dedicated group where that is the owner; for omitted groups it
requires an exact unique source row, identical Career/street footprints,
courtyard rings and collision heights. Then it creates the real
MappedNeighbourhood layer with current Career profile options, drains the
actual streaming scheduler at each source site's location in normal and
battery mode, checks the published wall or explicit hero fallback, and
raycasts a roof within a triangulated interior point. The roof must match
active collision height within 5 cm. Two negative controls verify that a
fake duplicate mapped reference and a removed dedicated reference fail.
No previous geometry budget, site count or courtyard/stadium/cleanup
assertion was lowered. The texture loaders are explicitly held in the
CPU geometry CLI rather than claiming that assets loaded.

**Actual result:** 83/83 catalog IDs covered (38 direct references,
44 ordinary streamed shells, one Grand hero fallback), 90/90 actual roof
probes for the 45 alternate owners across normal/battery, worst error
18.001 mm (Grand cap), no duplicate. The 40 selected-site inspectors all
pass their original <90 mesh cap (largest 67). The original full catalog
limit now passes (340 meshes, 542,686 triangles). Courtyard roof openness,
stadium pitch opening, distant visibility, repeat disposal all pass.
[Full CLI log](landmark-ownership-verifier.log).

## Actual quality discrepancy
Separate actual Chromium 140/WebGL, source Career-profile
MappedNeighbourhood scene with CityRelief and the legacy per-site
inspector, four areas (Delijorgji, Mangalem, Studenti, Polytechnic).
All 42 targeted source IDs in these four captures were mounted; the
actual GL context, console and local asset requests reported zero errors.
These are isolated real geometry layers, not a full game scene or FPS
benchmark; the two views have different surrounding ownership,
so do not treat them as before/after equivalence.

[Actual paired views of the height gap](landmark-ownership-height-gap.jpg)
and [per-case output](landmark-owner-render-qa.json).

Eight rows have materially lower current active source heights than the
old *authored estimates*:
- Delijorgji: 1184315630, 1184315631 — active 3.2 m, old 28.8 m.
- Mangalem: 1512253120–1512253125 — active 3.2 m, old 21 m.

Actual roof raycasts and collision records independently reproduce the
3.2 m heights. The old catalog numbers are not surveys. No height or
visual asset was guessed, changed or restored; accurate site-specific
floor counts and matching source footprints need dated evidence before
a separate source-height repair.

## Reproduce
```sh
cd webapp
node scripts/verify-tirana-landmark-geometry.mjs
cd ..
mkdir -p /tmp/tpg-coverage-render
webapp/node_modules/.bin/esbuild docs/tirana-facade-palette/landmark-owner-render-fixture.ts --bundle --platform=browser --format=iife --outfile=/tmp/tpg-coverage-render/main.js
printf '<!doctype html><html><body style="margin:0"><script src="/main.js"></script></body></html>' >/tmp/tpg-coverage-render/index.html
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs CHROMIUM_BINARY=/absolute/path/to/headless_shell node docs/tirana-facade-palette/landmark-owner-render-pairs.mjs
```
Use checked-in assets under webapp/public; the fixture serves only local
repo files. No full host build, CI, physical S25 performance or release
claim. Existing broad baseline regressions remain independent blockers.
