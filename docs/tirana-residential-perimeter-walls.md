# Mapped masonry walls in residential Tirana

The city’s OSM extraction already contained mapped physical walls, but no shared
residential wall importer or mesh layer consumed them. Existing guardrails,
historic fortifications and authored enclosures are not replaced.

Source: checked-in urban OSM archive (2026-09-12, [19.752, 41.285, 19.878, 41.375]),
SHA-256 `dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602`.
Geographic data © [OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright).
Regenerate from repository root with `python webapp/scripts/build-tirana-perimeter-walls.py`;
all archive chunks and the whole archive are checked against the pinned manifest.

The source has 270 ways tagged [`barrier=wall`](https://wiki.openstreetmap.org/wiki/Tag:barrier%3Dwall);
13 ways have a height tag. The residential subset has 77 ways and 739
short panels before runtime clearance checks. Each output row keeps its OSM
way ID, source edge number, original alignment, style category and whether
height came from a supported source tag. The 20 m proximity filter measures
against explicitly residential building edges; proximity does not identify
property ownership or verify that a given wall encloses a particular home.
Construction does not extend mapped lines, close open lines or synthesize
perimeters from parcels/house footprints. City walls, retaining walls,
fences, noise barriers and raised/underground ways are not imported. Generic
`building=yes` alone is not residential evidence. Thickness, unknown height,
unspecified masonry finish and gate clearances without a width are modeled
estimates, not surveyed dimensions. These counts do not represent all of
Tirana or all existing house perimeters.

Gate and entrance markers leave a gap, including when a gate lies directly on
the mapped alignment. The shared runtime masks roads, known road approaches,
pedestrian and bicycle paths, solid footprints, water, and the closed race
ribbon. Unsafe spans are omitted, not repositioned. The layer batches
body and coping into one mesh per active cell, limits new cells per frame,
and releases distant instance data. It changes neither physics nor pathing.
No Street View imagery, cadastral lines or private residence details were used.

## Clearance shortlist follow-up

Regenerate after source or world geometry changes:

```sh
python webapp/scripts/build-tirana-perimeter-walls.py
node webapp/scripts/compile-tirana-wall-clearance.mjs
node --test test/tiranaMappedPerimeterWalls.test.mjs
```

The shortlist retains safe sections of known OSM lines intersecting the edge
of a clearance mask. It does not extend source lines. A clipped end retreats
another 15 cm, short scraps under 1.2 m are skipped, and every retained
piece is checked as a continuous segment with the full coping width. The
generated shortlist is rechecked against the scene's current world and
Racing ribbon before rendering; it never tries to recover extra lines at
runtime. No new collision or simulated closed gates are added.

Against the exact shared city at `d97b1ff`, the previous whole-row rejection
retained 301 pieces from 47 mapped ways in 80 streaming cells (about 2.09 km).
The new shortlist preserves 390 pieces from 57 mapped ways in 96 cells
(about 2.49 km), before Racing's actual circuit exclusion. These are measured
coverage of a limited licensed source archive and not a citywide census or
a visual verification of private properties or gate designs.

## Additional walls and fences shared between the city maps

A second pass added 190 display panels covering 1,273.55 m on 31 OpenStreetMap ways. Sixteen ways are new to the layer. The other 15 extend existing runs. The panels occupy 42 streaming cells and add 22 joined corners. Both Tirana 27 and Racing use the same data and retain the existing runtime clearance checks.

| Example location in the game | Source ways | Additional panels | Length |
| --- | --- | ---: | ---: |
| Near Xhemal Alla | 745158350, 745356421 | 38 | 257.68 m |
| Near Bulevardi Gjergj Fishta | 1198742223 | 10 | 65.46 m |
| Near Bulevardi Migjeni | 1177290809 | 7 | 41.56 m |
| Near Vangjel Noti | 1293525601 | 6 | 38.37 m |
| Near Dritan Hoxha | 1184247129, 1184247133 | 3 | 21.45 m |
| Near Bulevardi i Ri | 1221094580 | 2 | 14.50 m |

The source is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. This pass compares the September urban archive above with the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) at 2026-12-12T21:21:21Z, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Both snapshots describe the same database. They provide a consistency check over time. No field survey or new imagery was used.

The candidate search includes mapped barriers up to 120 m from a mapped residential or living street, including park and recreation edges. The street name indicates proximity. Each accepted segment follows a mapped wall or fence whose way ID, ordered node IDs and endpoint coordinates agree across snapshots. Tags must agree or add a specific railing classification to a plain fence. The importer removes ambiguous wall types and unresolved fixme tags. It respects the source opening cuts and checks December gate, entrance and crossing nodes. The second pass excludes conflicts with existing panels, both road and building masks, water, yard gates and infill, selected trees and furniture, walking routes and all 20 stock race circuits. It runs after yard generation.

The 72 wall panels use 38 dry-stone and 34 general masonry modules. Of 118 fence panels, 76 use mesh and 42 use railings. The finish of 39 plain fence panels is an estimate. Seven panels carry an explicit source height. Other dimensions and fine details use the established game variants. No entrance or property line was inferred to close gaps.

To reproduce with a local copy of the pinned PBF, pyosmium and the webapp dependencies, run from the repository root.

```sh
python3 webapp/scripts/extract-tirana-boundary-extensions.py albania.osm.pbf /tmp/tirana-boundary-extensions.json
node webapp/scripts/compile-tirana-boundary-extensions.mjs /tmp/tirana-boundary-extensions.json
node --test test/tiranaBoundaryReturns.test.mjs test/tiranaResidentialFrontage.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs
```

## Additional frontages and returns (pass 106)

The two OSM snapshots and licence above apply here too. The infill compiler takes a reviewed list of 19 matching ways, including the far sides of larger blocks up to 300 m from a residential or living street. Where a fixture covers part of a way, the compiler reuses the panel splitter and checks the rounded endpoints again against both city layouts, existing boundaries, gate approaches, pedestrian paths and the 20 stock race courses. Earlier panels take precedence. The game reads the resulting table once, alongside the other mapped panels.

There are 149 additional spans across 29 streaming cells, totalling 981.46 m. Walls account for 46 spans (293.70 m) and fences for 103 (687.76 m). These add 12 eligible corner connections, two across cell boundaries. Only 11 spans have an explicit height. The others use estimated heights. These are mapped boundaries, including recreation edges. They do not establish ownership or exact property lines.

The 800 m sample around the Minibashkia nr. 2 reference (game coordinates 959.78, 181.98) contains four added panel centres near Bulevardi Zhan d’Ark, totalling 24.57 m. Candidates on Todi Shkurti failed clearance and were left out. Other review examples include masonry near Rruga Agim Quarri (way 1230006290), fencing by the pitch near Haki Gjici (467502381) and the 1.2 m fence near Dervish Hima (1181041051).

Run the following after generating the preceding table, using the same pinned extract.

```sh
python3 webapp/scripts/extract-tirana-boundary-extensions.py --frontage albania.osm.pbf /tmp/close.json
python3 webapp/scripts/extract-tirana-boundary-extensions.py --outer albania.osm.pbf /tmp/outer.json
node webapp/scripts/compile-tirana-boundary-extensions.mjs --infill /tmp/outer.json /tmp/close.json
node --test --test-isolation=none test/tiranaBoundaryReturns.test.mjs test/tiranaBoundaryFinishes.test.mjs test/tiranaResidentialFrontage.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs
python3 test/tirana_ordinary_boundary_source_test.py
```

## Ali Demi pitches and shared finishes (pass 107)

The December 12, 2026 Geofabrik Albania extract above marks both existing Ali Demi football pitches as `barrier=fence` (© OpenStreetMap contributors, ODbL 1.0). Neither September way had that tag. The compiler reads the December corners directly for [way 382264779 v7](https://www.openstreetmap.org/way/382264779/history/7) and [way 1123612795 v2](https://www.openstreetmap.org/way/1123612795/history/2). The outline of the first pitch changed between extracts. The September streets, mapped openings and exclusion areas remain in the clearance pass, along with the additional December openings.

Each pitch gains 17 clipped spans. The combined 233.53 m occupy four streaming cells. The western ends stay open for access. The three new two-way corner posts include one across a cell seam. The fourth junction already has three adjoining spans. All 1,934 earlier spans remain. The wire finish and 1.4 m height are estimates. Both games use the existing visual batches without new collisions.

Across the two shared maps the wire finish covers 994 spans (6.43 km) and masonry covers 475 spans (3.11 km), counting each mapped span once. The distant wire bays retain alternate strands of the near diamond pattern at 96 triangles instead of 144. Existing examples include ways 465680396 near Todi Shkurti and Mihal Grameno, 463878809 near Pjetër Budi and 1181516497 by Zhan d’Ark. The shared masonry tile now has a whole-texel half-brick offset, fixing missing vertical joints in alternating courses on walls including 1005822588 near Bajram Curri and 1195142852 near Myslym Shyri. These are material corrections. No new boundaries were inferred on those streets.

Run after the previous passes, then repeat the boundary tests above.

```sh
python3 webapp/scripts/extract-tirana-boundary-extensions.py --pitches albania.osm.pbf /tmp/tirana-pitches.json
node webapp/scripts/compile-tirana-boundary-extensions.mjs --pitches /tmp/tirana-pitches.json
```

## Fitted wall sections and metalwork

The shared near model follows the existing clipped span. A wall bay previously
stacked 11 overlapping boxes, including several end faces on the same plane
beside a gate. Masonry, stone and concrete now use one profiled central wall
and two matching half piers. Both faces have a sloped plinth, a shadow under
the coping and a crown draining to either side. The shadow at each pier
shares the same mortar coordinates as the field. The outside end is closed
even when the next bay is absent. The base remains open below grade.

The iron finish rounds the light on each shaft while leaving its head
faceted. The wire finish follows the slope of each strand, including when a
paving fit raises the lower rail. Both use baked vertex attributes. The
existing relief, rough concrete scan, materials, instance batches, clearance
and distant meshes are unchanged. The close triangle counts remain 132 per
wall bay and 240 per iron bay.

The input inventory used for the model checks contains 482 masonry, 192
stone, 27 concrete, 280 iron and 1,006 wire spans before scene exclusions.
They are existing spans. The profiles and finishes are authored details
within their original bounds. The checks use no new location evidence.

```sh
node --test --test-isolation=none test/tiranaBoundaryProfiles.test.mjs test/tiranaBoundaryFinishes.test.mjs test/tiranaBoundaryReturns.test.mjs test/tiranaFenceEnds.test.mjs test/tiranaFenceIronwork.test.mjs
```
