# Four missing buildings in central Tirana

## Why they disappeared

The central export omitted these building polygons. Their outer ways have no building tag because the type and floor count live on the parent multipolygon. The regional archive retains those members, but the neighbourhood layer historically deferred to the central export inside the original rectangle. A comparison that checks only closed building ways cannot find this omission.

The shared world and the November world now append the same four shells. Racing consumes the shared world. The shared neighbourhood renderer uses the four polygons so close and distant roofs preserve all three holes. The inner ways do not create extra buildings. The retained floor counts determine model heights at the existing game scale of 3.2 m per floor. These heights are visual estimates. The geometry alone cannot prove facade finishes or the current use of a particular entrance.

| OSM relation | Member ways, outer then inner | Location | Levels | Approximate net area |
| --- | --- | --- | ---: | ---: |
| [9472591 v3](https://www.openstreetmap.org/relation/9472591/history/3) | 623076360, 623076359 | 9 Katëshet, northern court | 1 | 974.26 m² |
| [9472592 v3](https://www.openstreetmap.org/relation/9472592/history/3) | 470177346, 623075140 | 9 Katëshet, southern court | 1 | 960.33 m² |
| [6786177 v6](https://www.openstreetmap.org/relation/6786177/history/6) | 459085885 | Retail block near Shëtitorja Murat Toptani | 1 | 814.41 m² |
| [12011047 v3](https://www.openstreetmap.org/relation/12011047/history/3) | 344111056, 884233550 | RTSH, Rruga Papa Gjon Pali II 11 | 4 | 1,939.08 m² |

The two low wings at 9 Katëshet are separate from the four existing nine-storey buildings. The outer and inner rings match the archived September 2026 OSM records and the 12 December 2026 Geofabrik extract at centimetre precision in the game's local projection. These are two snapshots of one map source. They do not constitute an independent survey.

The archived 6.2 m road template projected through two of these walls. The importer limits the wall side of the rendered asphalt on seven segments of service ways [471749099](https://www.openstreetmap.org/way/471749099) and [1206740886](https://www.openstreetmap.org/way/1206740886). It clips against the actual building perimeter in local street coordinates and reserves 2 cm for the existing pavement mask. Neither way reports a measured width. The opposite edge, centreline, path network, road data and routes stay unchanged. The pavement layer subtracts ground footprints separately.

## Whole-map cross-check

The offline tool processes every assembled tagged way and multipolygon component whose outer ring is fully in bounds, including components without numeric height information. It compares cyclic vertex sequences, allowing ring rotation and reversal. A different ID with more than 0.05 m² of intersection with any single game building enters the overlap queue. All inner rings contribute to the geometric comparison and intersection. Results for the 12 December 2026 [Albania extract](https://download.geofabrik.de/europe/albania.html) after these four corrections follow. The file SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.

| Source component | Same ID and rings | Same ID, geometry differs | Unmatched with overlap | Unmatched, separate | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ways | 33,466 | 339 | 152 | 106 | 34,063 |
| Multipolygon components | 39 | 4 | 8 | 4 | 55 |
| Total | 33,505 | 343 | 160 | 110 | 34,118 |

The game exports contain 34,061 building records. The table counts source components, so these totals need not agree. The unresolved rows include map revisions, aliases, parts and separately rendered landmarks. Among the 110 separate candidates, 18 are parts and 88 more lack a numeric height or floor count. The remaining four include three custom landmark sites (Kryeministria, Orthodox Cathedral and National History Museum) and the [previously withheld shop](tirana-citywide-current-osm-crosscheck.md). The overlap queue can contain omitted extensions. These numbers cannot measure how many real buildings are missing. Blocks outside the bounds, unassembled invalid geometry, open ways and buildings absent from OSM need other evidence.

## Reproduction

Run from the repository root. Only the optional whole-map comparison uses pyosmium and an external PBF. Normal builds consume the checked-in polygons.

```sh
node webapp/scripts/tirana/centralRelations.mjs
node --test --test-isolation=none --test-concurrency=1 test/tiranaCentralRelations.test.mjs test/tiranaUrbanWorld.test.mjs test/tiranaNeighbourhood.test.mjs
npm run test:navigation --prefix webapp -- centralRelationShells --minWorkers=1 --maxWorkers=1
python3 webapp/scripts/tirana/extractBuildingAreas.py albania.osm.pbf > /tmp/areas.json
node webapp/scripts/tirana/auditBuildingAreas.mjs /tmp/areas.json > /tmp/area-review.json
```

Tests verify archive identity, source levels, road masks, protected surfaces, canopy points, earlier shells and all twenty built-in race routes. A Three.js test checks that a ray enters each courtyard without hitting a roof and hits the expected roof beside it in both meshes. These checks do not certify the absence of dynamic prop collisions or verify street photography.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
