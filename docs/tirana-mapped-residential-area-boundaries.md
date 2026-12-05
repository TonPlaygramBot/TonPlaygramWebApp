# Shared Tirana residential-area boundary supplement

This layer uses real OSM barrier lines wholly inside mapped ordinary residential land-use outlines that lacked a nearby individually tagged dwelling or park in the first pass. It does not trace property parcels or assume new wall lines. It retains the sensitive-context exclusions, mapped access openings, road, water and building clearance in both map variants, and clearance against all active racing routes. A broad context is not proof of ownership; fence and wall appearance/dimensions without explicit tags are estimates, not photo measurements.

In the existing 12 September 2026 ODbL archive, 87 candidate spans became **74 new render placements across 23 existing grid cells**, including 63 rail/mesh spans and 11 masonry panels from eight mapped ways, 459.87 metres total. This keeps the earlier 904 panels in place. All additions stream through the same existing visual-only wall and fence layer in Streets and Racing. No gates, drive paths, physics/collisions, cameras, or controls change. This is not a census of Tirana's walls.

```sh
PYTHONDONTWRITEBYTECODE=1 python webapp/scripts/build-tirana-mapped-boundaries.py --residential-areas-only /tmp/residential-boundaries.json
node webapp/scripts/compile-tirana-mapped-boundaries.mjs --residential-areas-only /tmp/residential-boundaries.json
node --test test/tiranaOrdinaryBoundaryRendering.test.cjs
```

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The pinned source and prior source metadata remain unchanged.
