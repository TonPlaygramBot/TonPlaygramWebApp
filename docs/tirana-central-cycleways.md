# Central Tirana cycle paths

This page describes the original nine paths. The [district expansion](tirana-district-cycleways.md) applies the same treatment to 39 more mapped routes and extends clearance checks.

Tirana 27 and Racing share the same street detail layer. Changes here concern scenery only. Road centre lines, route finding, collision and the archived source registry stay intact.

## Luigj Gurakuqi

The local [Albania OSM extract](https://download.geofabrik.de/europe/albania.html) contains two records covering the western stretch.

- [Way 174414678 v32](https://www.openstreetmap.org/way/174414678/history) has a right-side lane tag. In the base game this provides a calculated offset from the street.
- [Way 1569568051 v1](https://www.openstreetmap.org/way/1569568051/history) was added on 18 October 2026. Its five nodes map a separate asphalt path with two lanes. Its geometry takes drawing precedence over the five westbound offset segments starting at node 4659334457. Seven estimated sections east of that node are retained. The eastern endpoints do not meet, so no link is invented. The new width of 2.4 m and two-way operation are visual estimates based on the lane count and absence of a one-way tag.

The new coordinates use the game's fixed conversion of longitude relative to 19.8188 and decreasing latitude from 41.3275 at 111,320 m per degree with cosine longitude correction, rounded to centimetres. The related [market audit](tirana-pazari-trade.md) identified this overlap. The Hoxha Tahsin track tag still lacks independent geometry on the adjoining stretch.

## Other central paths

The nine asphalt ways total 2,626 m of centre line before crossings and route exclusions. The right-hand arrows follow OSM node order on the three one-way sections. Two-way sections use opposing arrows, paired cycle symbols and a dashed divider.

| Map corridor | OSM ways | Approximate alignment length |
| --- | --- | ---: |
| Luigj Gurakuqi | 1569568051 | 219 m |
| 9 Katëshet and the northern centre | 670005929, 733619423, 670005947 | 665 m |
| Bulevardi Dëshmorët e Kombit | 674375224, 674375220, 1056181380 | 926 m |
| Lana approaches | 459034659, 727041327 | 816 m |

Widths follow the original map when tagged. The 1.8 m width on 727041327 is an existing estimate. The eight existing ways retain their shared node connections. A comparison with the newer extract found positions differing by about 0.1 m on node 6315664512 and 4.3 m on node 13633636309. The latter also anchors a separate connection. Both remain in the original map frame for continuity.

Paint patterns, colour, wear and low precast edging are original illustrative details. Edging appears only where a parallel road leaves clearance. Cross streets, foot accesses, crossings, buildings and race ribbons interrupt the relevant parts. The shader and ground use local heights. Clipping the strip to road and sidewalk boundaries keeps arrows on both surfaces. Short joining links retain their earlier markings. At 9 Katëshet the lane paint and edging stop around the existing shelter, containers, lamp and trunk bases. These clearances use the local furniture placements and estimated envelopes.

Streaming uses the shared city work queue and two reusable 128 × 1024 canvas maps, with one surface draw and at most one instanced edge draw per visible path. All nine completed paths can stay cached until scene retirement. The full game street data, without a race ribbon, produced 1,281 rendered tiles, 86 excluded tiles, 5,206 surface triangles and 392 short edge pieces in the street profile. These are counts of generated scenery.

Geography © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The Albania PBF SHA-256 was `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. This check used local map data. No new Street View images were reviewed for this layer.

## Checks

```sh
node --test --test-isolation=none test/tiranaCentralCycleways.test.mjs test/tiranaStreetDetail.test.mjs
npm run test:navigation --prefix webapp -- CentralCycleways.navigation --maxWorkers=1 --minWorkers=1
```
