# Tirana construction status and façades

The shared neighbourhood layer renders the same original footprints in Tirana
Streets, Tirana 27 and Racing. Its old construction filter skipped the entire
close-range finish even where the source now describes an ordinary building.

## Existing footprints

Of 193 neighbourhood footprints with construction tags, 192 way IDs still
appeared in the Albania extract. We required the same OSM ID and a closed way
with approximate overlap of at least 70% in each direction. The importer samples
the union of the two extents on a 48 × 48 grid. This is a conservative identity
check for rendering, not a cadastral comparison.

| Current OSM classification | Count | Rendering |
| --- | ---: | --- |
| Construction | 148 | Unfinished slab and concrete piers, safety mesh, partial brick infill, ribbed hoarding and gate |
| Apartments | 33 | Existing apartment wall and window treatment |
| Unspecified building | 4 | Existing general building finish |
| Ruins | 1 | Retain the source shell without active site detail |
| Major footprint change | 6 | Retain the original, pending review |
| Absent way ID | 1 | Retain the original, pending review |

These are map classifications as of the extract date. They do not establish
a completion or occupancy date. No new addresses, floor counts, surveyed
dimensions or collision footprints are inferred. Original heights remain,
including one-storey placeholders where levels were missing. The mesh details
are procedural visual approximations. They are not observations of the exact
gate, brick courses or scaffold at an address.

The status resolver only acts on previously construction-tagged render copies.
Both the district shell and close render pass use it. Local detail is bounded
to the top of the existing shell and projects less than 13 cm from a wall.
The longest elevation gets full detail on the original sites. Other sides use
simpler panels and supports. Geometry is batched by cell with the existing trim material
and released by the existing cell eviction path. No new texture assets, runtime
network calls, or per-frame simulation steps are required.

## Six additional construction footprints

Each new outline is a closed `building=construction` way inside a distinct
`landuse=construction` way in the same extract. The two Irfan Tërshana
buildings share one site. Both games use only the inner building outlines
for the rendered shells and collisions. The surrounding parcels remain open.

| Nearby road | Building way | Enclosing landuse way |
| --- | --- | --- |
| Brigada VIII | [1567931236 v1](https://www.openstreetmap.org/way/1567931236/history/1) | [866028721 v4](https://www.openstreetmap.org/way/866028721/history/4) |
| Liman Kaba | [1568006555 v1](https://www.openstreetmap.org/way/1568006555/history/1) | [1290519116 v5](https://www.openstreetmap.org/way/1290519116/history/5) |
| Gjon Krisli | [1572364113 v1](https://www.openstreetmap.org/way/1572364113/history/1) | [1572364112 v1](https://www.openstreetmap.org/way/1572364112/history/1) |
| Unaza e Madhe e Tiranës | [1572445870 v1](https://www.openstreetmap.org/way/1572445870/history/1) | [1539137894 v1](https://www.openstreetmap.org/way/1539137894/history/1) |
| Irfan Tërshana | [1576453673 v1](https://www.openstreetmap.org/way/1576453673/history/1), [1576453674 v1](https://www.openstreetmap.org/way/1576453674/history/1) | [1319068309 v2](https://www.openstreetmap.org/way/1319068309/history/2) |

The extract supplies neither heights nor floor counts for these six ways.
They use the existing 3.2 m visual placeholder with unfinished concrete,
infill and metal hoarding. The gate faces a nearby named street using the
shared frontage calculation. Folded panels, hinges, bolt and warning stripe
are procedural details. No surveyed access point, future façade, completion
date or current tenant is implied. The [earlier southern roof review](tirana-south-neighbour-roof-check.md)
excluded 1572445870 from finished buildings. It remains classified as works.

The game-world checks require 3.5 m separation from other buildings and 15 m
from all 20 urban race lines. They also check road and footpath clearance
of at least 8 m from the centreline and 5 m beyond the half-width, and
screen for water, parks, trees, yard entrances and boundary panels.
The game and extract use different path inventories. A separate check
of nearby OSM highway lines found no intersections. The closest was
[footway 1567931237](https://www.openstreetmap.org/way/1567931237),
6.28 m from the Brigada VIII footprint.

A mesh audit of the 148 original active sites and the six additions counted
271,114 triangles across the set, with at most 3,094 per site. Three sites
from the separate [exterior review](tirana-exterior-evidence.md) also use the
same relief and are covered by separate tests. Distant district
shells do not load this relief. These counts describe the geometry in
isolation and are not measurements of frame rate or concurrent draw calls.

## Reproduce

Source © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL, via [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html).
Snapshot timestamp `2026-12-12T21:21:21Z`, SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Use the pinned local PBF, Python 3.11+ with osmium, and Node. The public
latest download changes over time. Review exclusions on stderr and diff the
output before replacing the checked-in table.

```sh
python webapp/scripts/tirana/extract_construction_status.py /path/to/albania.osm.pbf > /tmp/constructionStatusData.mjs
diff -u webapp/src/games/tirana-neighbourhood/constructionStatusData.mjs /tmp/constructionStatusData.mjs
python webapp/scripts/tirana/verify_work_sites.py /path/to/albania.osm.pbf
npm run test:navigation --prefix webapp -- siteFormwork exteriorRevisions --maxWorkers=1 --minWorkers=1
node --test --test-isolation=none test/tiranaReviewedApartmentWays.test.mjs
node --test --test-isolation=none test/tiranaWallWindows.test.mjs test/tiranaApartmentFacadeLayers.test.mjs test/tiranaCityCompletion.test.mjs test/tiranaCityCompletionRuntime.test.mjs
```

Suggested checks include way 835267497 on Rruga Shijaku, way 1207886679 on
Rruga Hamdi Pepo and way 1300722842 on Rruga e Kavajës for active works, and
way 1222375129 on Rruga Jordan Misja for the updated apartment treatment.
