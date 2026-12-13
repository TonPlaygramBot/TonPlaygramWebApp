# Residential walls and railings in Tirana 27 and Racing

Both games use `MappedPerimeterWalls`. The new batch adds 467 panels along 3,050.13 metres of mapped lines. The layer now has 1,445 panels in 318 streaming cells, up from 978 panels in 234 cells. The supplement touches 113 cells and 61 OSM ways. Of those ways, 39 are new to the layer. The other 22 complete portions of already represented ways.

| Visual finish | Additional panels |
| --- | ---: |
| Masonry | 88 |
| Dry stone | 37 |
| Wire mesh | 273 |
| Metal pickets | 69 |

These are game art choices. For 18 previously unrendered ways tagged only `barrier=fence`, the generator selects the existing metal picket model. The generated `estimatedPickets` field identifies those ways. Established way finishes and explicit wire tags take priority. Dimensions without source tags are estimates.

## Evidence and clearance

The archive is the September 12, 2026 Tirana extract under `assets-source/tirana-urban`. The generator verifies every chunk and the full archive against the existing SHA-256 pin. Map data and derived coordinates © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

Each row identifies a real `barrier=wall` or `barrier=fence` way and source edge. A span qualifies if it lies inside a simple mapped residential land-use outline or its midpoint lies within 24 metres of a mapped ground-level residential or living street. Larger closed residential polygons are considered alongside the smaller areas used in the previous pass. This context does not establish ownership, verify the appearance of an individual home or imply an exhaustive survey.

The importer keeps entrance cutouts and the existing site exclusions. It checks overlaps per span so an already represented way can supply another section. After the street and building masks, 995 spans cleared both map snapshots. Of those, 382 overlapped earlier boundaries and 146 failed additional clearance checks, including the playable city limits. The remaining 467 clear the gate approaches, earlier rails, kiosk areas, ordinary road and pedestrian routes, and all 20 race tracks including their surface triangles. The shared renderer rechecks world clearance and the selected course. Only scenery changes. The existing collision data, navigation, cell streaming, level of detail and disposal behaviour remain in effect.

## Regeneration

Run from the repository root after the original wall, yard and pedestrian railing inventories are available.

```sh
PYTHONDONTWRITEBYTECODE=1 python webapp/scripts/build-tirana-mapped-boundaries.py --residential-frontage /tmp/frontage.json
node webapp/scripts/compile-tirana-residential-frontage.mjs /tmp/frontage.json
PYTHONDONTWRITEBYTECODE=1 python test/tirana_residential_frontage_source_test.py
node --test --test-isolation=none test/tiranaResidentialFrontage.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs test/tiranaBoundaryFinishes.test.mjs
```
