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
