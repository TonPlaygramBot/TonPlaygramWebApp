# Delijorgji: two source-matched volume corrections (1 January 2027)

## Scope and evidence

Two exact existing residential OSM footprints in the shared Career, Streets and Kart maps were using the **3.2 m unknown-height placeholder**. No footprint, material, street, business, collision footprint, ID, OSM tag or licensed asset is replaced. The guarded exterior-photo review path assigns a **nine-level visual estimate (28.8 m using the existing 3.2 m/level convention)**. It deliberately does not assign a wall colour.

| OSM way | Exact retained identity | Evidence |
|---|---|---|
| [1184315630](https://www.openstreetmap.org/way/1184315630/history/1) | elongated southern riverside block with angled southeast end | lower-right plan footprint, angled foreground right block in aerial photo |
| [1184315631](https://www.openstreetmap.org/way/1184315631/history/1) | stepped perpendicular west-corner block | lower-left plan footprint, three tall glazed bays at the foreground left of the aerial photo |

Both official [5630](https://api.openstreetmap.org/api/0.6/way/1184315630/full.json) and [5631](https://api.openstreetmap.org/api/0.6/way/1184315631/full.json) were independently re-read on 2027-01-01: version 1, 2023-06-22, only building=apartments; no numerical height or levels. Ordered node positions projected with WORLD origin (41.3275, 19.8188), 111320 m/degree and longitude cosine match the retained centimetre-rounded footprints to 4.40 mm and 4.04 mm RMS respectively. These are coordinate-rounding errors, not survey accuracies. OSM contributor data remain ODbL.

* [Landscape Roidis plan and description, published August 2020](https://mooool.com/en/lana-park-by-landscape-roidis.html): original master plan describes the ground and first floor commercial areas and residential floors 2–8. [Architect's project documentation](https://roidis.com/portfolio/residential-complex-lana-park-tirana-albania/) confirms phased construction through 2022.
* [Access Albania market report, page 28](https://cdnc.heyzine.com/files/uploaded/v2/0dfb9a90032d4da36e452f0c847e9c0b359382b3.pdf#page=28): actual west-corner aerial view with both adjoining foreground blocks and curved road/riverside bridge. The two blocks' proportions and positions correspond to the plan; the elongated block has successive stacked rows above the glazed podium; the perpendicular building has three stacked glazed projections. A large dark glazed section makes exact counting from the photograph alone uncertain.
* [Developer's archive](https://parkconstruction-al.com/author/park/) (indexed March 2017 description, direct page currently challenge-gated): describes the nine-storey complex with two commercial/office levels and seven residential levels. [Contractor reference](https://geco.al/portfolio-item/park-construction-albania/) describes a 1- and 9-storey permit and also uses the wording “10 storey”; not a measured individual building schedule. Seven adjacent retained OSM footprints are already tagged building:levels=9. The project-level nine-level estimate is better supported than the demonstrably wrong one-storey placeholder. No numerical survey available; do not assert exact physical metres or exact individual floor counts.

The plan match was fitted to seven existing 9-level footprint centres only, not to either new target: control-centre RMS 3.17 px on 626×870 publication. The held target outline bounds average absolute discrepancy 10.34 px and 7.70 px; the bottom-row relationship and angled/stepped silhouettes are recognizable in the aligned plan and aerial source. [Numerical fit](tirana-delijorgji/plan-fit.json). No source photographs or plan images are redistributed, used as textures or committed.

## Validation

Exact main tested: `3caf5ed2fa2fe332f9ce4b922b07aaee1f351187`.
* 34,084 world rows per mode; SHA-256 comparison of serialized outputs confirms exactly those two rows changed, no added/removed rows, identical retained coordinates and source tags. Audit across Career, Streets and Kart succeeded; unknown placeholders 28,634 → 28,632.
* New Node regression: baseline 4 failed/1 passed, candidate 5/5. Exact-positive and negative guard cases (changed height, new source levels, wrong footprint, changed building kind, parts, roofs, holes and polygons); seven known neighbouring heights and all six uncorroborated Mangalem heights unchanged.
* Existing reviewed height-navigation suite including the two new rows: 65/65, verifies close and distant shell heights, nine window rows, retained original polygon and all three world modes. Party-wall suite 6/6. Combined run 72/73 due to pre-existing RoomContinuity failure (expects 4 uniforms, receives 11); same failure on exact baseline. No weakening tests or unrelated code changes.
* Actual MappedNeighbourhood streaming for both ordinary and Career-detail configurations, battery and non-battery: nine actual owners per config, 36/36 downward interior roof rays for each baseline and candidate, max roof error 0.000000763 m. No duplicate ordinary/reference ownership. See [baseline](tirana-delijorgji/baseline-owners.json) and [candidate](tirana-delijorgji/candidate-owners.json).
* Nine-block actual renderer geometry export from the production builder: 3 mesh groups unchanged; 5,515 → 6,555 triangles (+1,040), 16,545 → 19,665 vertex records. [Actual matched Blender massing comparison](tirana-delijorgji/actual-geometry-comparison.jpg) uses these generated meshes and linear vertex/material colours on a neutral stage. It is NOT a full-game screenshot, photoreal façades, actual shader/texture output or measured device performance. No new texture. [Summary](tirana-delijorgji/qa-summary.json).

## Reproduce locally

In a disposable exact-base checkout install pinned webapp dependencies (ignore scripts for the focused CLI). Copy the new test and verification script to this checkout. Run the baseline with the unchanged registry and the candidate with the two exact rows.

```sh
cd webapp
node --test scripts/tirana-delijorgji-reviewed-heights.test.mjs
node scripts/audit-tirana-mapped-heights.mjs
./node_modules/.bin/vitest run --config vitest.navigation.config.mjs src/games/tirana-neighbourhood/reviewedBuildingHeights.navigation.test.ts src/games/tirana-neighbourhood/partyWalls.navigation.test.ts src/games/tirana-neighbourhood/roomContinuity.navigation.test.ts
./node_modules/.bin/esbuild scripts/verify-tirana-delijorgji-owners.ts --bundle --platform=node --format=esm --outfile=/tmp/delijorgji-verifier.mjs
# baseline expected 3.2; candidate 28.8; same exact entry point.
node /tmp/delijorgji-verifier.mjs 28.8 /tmp/candidate
blender -b -t 2 -P ../docs/tirana-delijorgji/render-delijorgji-geometry.py -- /tmp/candidate-geometry.json /tmp/candidate-geometry.png
```

**HOLD:** full app production build, required CI, physical Galaxy S25 Ultra, and actual browser rendering unverified. Browser binary missing, official download 403. No new dependencies, costs, photo asset copying or live deployment. Façade ribbon balconies, glazed end bays and orange cladding remain an independent source-faithful artwork task. Revert the exact isolated commit to roll back.
