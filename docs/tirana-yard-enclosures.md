# Tirana yard walls, fences, hedges and gates

This pass compares mapped ground-level barriers against the city used by both Tirana 27 and Racing. The street names below identify nearby roads for inspection. A nearby house or road does not identify the owner of a wall. There is no inferred property line around an unmapped house.

| Geometry added | OSM ways | Panels | Length | Nearby mapped roads |
| --- | ---: | ---: | ---: | --- |
| Masonry | 2 | 7 | 37.95 m | Korabi, Unaza e Madhe e Tiranës |
| Fence | 4 | 12 | 63.66 m | Grigor Heba, Petrela, Memo Bejko, Binak Alia |
| Hedge | 6 | 54 | 365.05 m | Dritan Hoxha, Gjergj Fishta, 28 Nëntori |

The 73 panels occupy 22 stream cells. They retain the alignment and way and edge references in the December extract. The art uses estimated heights, thicknesses and finishes. None of the new 73 panels has a surveyed height. Some hedges border roads. Their residential context does not establish that they enclose a house. Street View imagery was not a source of geometry.

The existing 1,968 panels remain. Where the alignment of an installed edge moved between snapshots, the compiler rejected a second parallel line. It also tested both game worlds, active racing ribbons, earlier walls, yard approaches, pedestrian paths, canopy trees and street props. The existing limit on added panels in a 72 m cell is unchanged. The renderer can still exclude panels at runtime.

Two mapped gate nodes near Albanopoli and Qemal Stafa coincide with a pair of existing panel ends on their respective ways. The modelled opening between the posts is about 3.56 m in each case. The width includes clearance and is not a survey measurement. Other unconfirmed openings stay open without extra gate hardware. Gate details fold against the existing sides, leaving the passage available to walkers.

## Sources and regeneration

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The generated geographic rows share this licence.
- The checked-in [September 12, 2026 urban archive](../assets-source/tirana-urban/source.osm.json.gz.parts.json) supplies existing clearance, street and residential context. The compiler verifies the archive and its parts.
- The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) dated December 12, 2026 supplies barrier, entrance and gate evidence, and additional housing and exclusion context. Its required SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The script rejects a different snapshot. Keep the PBF and intermediate file outside the app.

Use Python 3.11 or newer with osmium 4.4 and the existing webapp dependencies, from the repository root.

```sh
python -B webapp/scripts/extract-tirana-yard-enclosures.py /path/to/albania.osm.pbf /tmp/yard-spans.json
node webapp/scripts/compile-tirana-boundary-extensions.mjs --yards /tmp/yard-spans.json
python -B test/tirana_ordinary_boundary_source_test.py
node --test --test-isolation=none test/tiranaResidentialFrontage.test.mjs test/tiranaMappedOrdinaryBoundaries.test.mjs
```

## Longer returns and central railings

The same reproduction commands now add another 33 spans, 150.81 m in 10 cells, while retaining the 73 earlier spans. The six selected ways use the December extract above. The second search also considers December residential land use and mapped residential or living streets up to 120 m away. Every span still requires an explicit barrier way. These include public railings in the centre and do not establish ownership of a plot.

| OSM way | Added spans | Length | Evidence |
| --- | ---: | ---: | --- |
| 1558799739 | 10 | 70.18 m | Wall continuing around an existing corner. The masonry finish is estimated. |
| 1174129014 | 1 | 1.72 m | Metal fence near Rruga Skender Kosturi |
| 1292681654 | 10 | 15.32 m | Curved metal railing with a tagged height of 1 m |
| 1572032203 | 4 | 17.16 m | Metal railing with a tagged height of 1 m |
| 1572032208 | 3 | 13.75 m | Metal railing with a tagged height of 1 m |
| 1359386507 | 5 | 32.68 m | Fence with an estimated wire finish |

Twenty-two of the new spans have midpoints within 350 m of the map origin. The 2,020 surviving wall and fence spans feed the shared scenery and existing collision plan. The 54 hedges remain scenery. A third pair of open gate leaves now fits on way 1184099780. Its mapped gate lies within 4 cm of the centre of the 4.65 m gap between clipped ends. Both posts must remain on their original mapped source edges, within one 40 cm sample and 15 cm of clearance beyond the source cut. The width is the available passage in the model. The decorative leaves fold outside it.

## Visual checks and limits

The Esri World Imagery review covered the road edges and surrounding roof groups at [Qemal Stafa](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97963/145508), [Zhan d’Ark](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97970/145505), [central Tirana](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97967/145502) and [the northern return](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97945/145504). The individual capture dates are unknown. Narrow railings, gates and areas under trees are hard to resolve at this scale. The coordinates come from OSM.

Street photographs by IrdiIs on Panoramax, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), inform two local finishes. The [17 February 2026 approach to Qemal Stafa](https://panoramax.xyz/#pic=074ecd43-9f4c-4950-b5cc-5ddf5371db84) and [closer view](https://panoramax.xyz/#pic=8e577ac0-b3a9-4930-b051-fd5095d0de74) show pale plaster, dark ironwork with bent tips and a gate. The five rendered spans of way 1233009531 use a plaster base with dark rails. On [Zhan d’Ark on 28 February](https://panoramax.xyz/#pic=41137000-4e18-4f13-bbc3-573f947d2324), a low base carries gold-coloured ironwork beside a stone wall. Three spans of way 1181516497 use that railing profile and the adjacent span of way 1181516496 uses the existing stone finish. Heights, details and proportions are estimates inside the existing bounds. Google Street View returned HTTP 429. No imagery was included or traced.

Separately, 5,004 base yard edges and 22,943 infill edges without a gate keep their upright bars or crossed grilles in the distant view. These are the original procedural yards. They retain their positions, entrances and end piers. The distant material draws the open metalwork between the plinth and top rail, using five box instances per unsplit section instead of seven.

```sh
node --test --test-isolation=none test/tiranaBoundaryReturns.test.mjs test/tiranaBoundaryFinishes.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs test/tiranaPerimeterAccess.test.mjs test/tiranaFencePaving.test.mjs test/tiranaDrivewayDistance.test.mjs test/tiranaResidentialYardArt.test.mjs
```
