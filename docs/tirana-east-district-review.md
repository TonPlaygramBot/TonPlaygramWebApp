# Ali Demi, Qyteti Studenti and Rruga e Elbasanit

## Review scope

The comparison uses the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) for 12 December 2026 at 21:21:21 UTC. Its SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Map geometry and tags © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

The audit uses local coordinates in metres, with east along positive X and south along positive Z. It classifies segments at their midpoint and buildings at the mean of their outer vertices. The two rectangular review areas take priority over the corridor. The windows do not define administrative borders.

| Window | Game street and path segments | Matching segments | Game buildings | Exact outlines |
| --- | ---: | ---: | ---: | ---: |
| Ali Demi, X 800–2650 and Z −510–300 | 4,371 | 4,255 | 1,054 | 1,020 |
| Qyteti Studenti, X 900–1700 and Z 520–970 | 1,450 | 1,446 | 398 | 398 |
| Within 160 m of the mapped Rruga e Elbasanit, outside the two rectangles | 3,160 | 3,128 | 743 | 720 |
| **Total** | **8,981** | **8,829** | **2,195** | **2,138** |

The segment comparison checks both endpoints, grade, use and available source identifiers. A matching outline says nothing about the building height, tenants or current paint. The remaining game records include 152 segments with geometry, class, identity, grade or ambiguity issues, 16 changed building outlines and 41 buildings without a corresponding source component. A further 279 source segments and 13 source building components lie inside the game bounds without a direct match. These can include changed ways, duplicate outlines, construction or segments split by an intermediate node. The review leaves road and collision geometry intact.

## Visible changes

* **Rruga Ali Demi** uses mapped paving stones on both sides of 104 segments and only on the right of five one-way segments. The latter keep a plain verge on the other side. The material applies to the nine ways listed in `pavementFinish.mjs`. The street still shares its asphalt palette with Petro Nini Luarasi. Two segments of [way 555456536](https://www.openstreetmap.org/way/555456536/history/12) retain their archived bend at node 1842485976. The node moved about 0.81 m in the source. The same adjacent node IDs and way-wide paver tags remain in version 12, so the finish is supported independently of that geometry discrepancy.
* **Qyteti Studenti** uses seven mapped door locations on existing dormitory walls. Each door replaces the old centered entry. Number plates use the mapped building names and a game-designed typeface. Ground-floor windows now clear the entrance canopy on either side of the opening, including on the other 14 campus meshes using their existing default entrances. Godina 16 has a light upper wall and gray base, with the observed finish continued around the building. The colour and plinth height are visual estimates.
* **Rruga e Elbasanit** uses a grass finish on the existing median surfaces along 32 segments of [way 358955883](https://www.openstreetmap.org/way/358955883) and [way 358955890](https://www.openstreetmap.org/way/358955890), between Z 1203 and 1599. The opposing left verges share a continuous world-space pattern. The street-facing sidewalk on the right remains raised. The finish uses lateral byte 255 on unraised material 29 in the existing pavement batch. This review changes neither the width nor the elevation of the median.

| Residence | Entrance node | X | Z |
| --- | --- | ---: | ---: |
| Godina 2 | [12072531796](https://www.openstreetmap.org/node/12072531796) | 994.95 | 826.88 |
| Godina 3 | [12207477667](https://www.openstreetmap.org/node/12207477667) | 1028.93 | 811.80 |
| Godina 9 / 10 | [12068939900](https://www.openstreetmap.org/node/12068939900) | 1141.78 | 721.23 |
| Godina 18 | [12072531775](https://www.openstreetmap.org/node/12072531775) | 1440.68 | 736.78 |
| Godina 20 / 21 | [12084064394](https://www.openstreetmap.org/node/12084064394) | 1542.06 | 811.31 |
| Godina 22 / 23 | [12084064395](https://www.openstreetmap.org/node/12084064395) | 1498.82 | 871.45 |
| Godina 28 | [12084064393](https://www.openstreetmap.org/node/12084064393) | 1597.23 | 824.60 |

## Visual references

Panoramax photos by IrdiIs, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), were checked visually. No photos or photo textures ship with the game.

* [Godina 16 on 12 February 2026](https://panoramax.xyz/#pic=952c5735-7c88-418a-9a85-a4498c0dd43b), looking south past the west end of the block.
* [North approach on 4 March](https://panoramax.xyz/#pic=d38c3f02-fdd2-4726-821f-e3fb61a9ebd7) and three views towards Sauk on 16 February at [Z 1373](https://panoramax.xyz/#pic=848087fb-7035-4887-8904-13eb584d0c51), [Z 1551](https://panoramax.xyz/#pic=ad9201fd-fa41-4e0c-8467-66f2ecf7b078) and [Z 1598](https://panoramax.xyz/#pic=fc724693-5785-4959-b370-e77c68241c18). The [urban section on 28 February](https://panoramax.xyz/#pic=4e16a3f8-41ee-4ec2-93ad-59beafa03b1e) has a different divider and remains unchanged.

## Reproducing the comparison

Run from the repository root with Python 3.11+, pyosmium and Node. Use the same PBF for both exports. A newer snapshot can change the comparison.

```sh
python3 webapp/scripts/tirana/extract_street_segments.py albania.osm.pbf streets.gz
python3 webapp/scripts/tirana/extractBuildingAreas.py albania.osm.pbf > buildings.json
node webapp/scripts/tirana/auditBuildingAreas.mjs buildings.json > building-review.json
node webapp/scripts/tirana/auditEasternDistricts.mjs streets.gz buildings.json building-review.json districts.csv
node --test test/tiranaEastStreetReview.test.mjs
npm run test:navigation --prefix webapp -- EastStreetReview StudentResidences --maxWorkers=1 --minWorkers=1
```
