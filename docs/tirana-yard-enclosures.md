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
