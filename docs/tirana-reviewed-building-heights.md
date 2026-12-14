# Tirana building height review, December 2026

The two Streets world exports and Kart Royale Racing agree on the same 34,057 unique building IDs, shell outlines and heights. The terrain, map boundaries, source tags and building outlines are unchanged. The shared review runs after authored landmark corrections and again at the mapped-cell boundary for direct consumers. A second pass is a no-op. Each entry checks the original height, outline length and first projected point. Parts, raised shells, prior overrides and new vertical evidence take precedence. The model retains the former height and labels the basis and OSM version independently of source tags.

## Five reviewed shells

Model heights use the map convention of 3.2 m per storey. These are visual estimates. Four use mapped storeys and one uses a name. The latter is explicitly distinguished in the data.

| OSM way and reviewed version | Previous → current (m) | Evidence |
| --- | --- | --- |
| [404972899 v4](https://www.openstreetmap.org/way/404972899/history/4) | 12 → 54.4 | The retained apartment and December record both read “17 katëshi”. This estimate from its name has no numeric height or floor tag. The four “Nëntë katëshi” ways already have nine levels and 28.8 m each. |
| [405763973 v6](https://www.openstreetmap.org/way/405763973/history/6) | 3 → 9.6 | Lois Apartment has three levels and an unusable zero height. The revised v7 outline still has three levels. |
| [838247433 v2](https://www.openstreetmap.org/way/838247433/history/2) | 1 → 25.6 | Rruga Tahir Sinani lists eight levels and a conflicting 1 m total. Keep both tags and render eight levels. |
| [1210631491 v4](https://www.openstreetmap.org/way/1210631491/history/4) | 3.2 → 22.4 | Seven levels on the same outline and address at Rruga Medar Shtylla 40. |
| [1512253127 v5](https://www.openstreetmap.org/way/1512253127/history/5) | 3.2 → 25.6 | Eight levels on the same named pair of staircases at Rezidenca Kadiu. The newer footprint moved, so only the floor count transfers. |

Keep the existing authored tower heights. In particular the revised outline of 885643060 spans an adjoining tower already represented by 885643061. Raising both would duplicate its mass. The revised 624100501 shell also overlaps a neighboring address, requiring separate outline review.

## Coverage and limits

29,684 shells were at or below 3.2 m before this review and 29,680 remain in that range. This includes genuinely low structures. **28,709** still carry the unknown-height placeholder. Neither street names nor neighboring heights establish their actual dimensions.

The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) dated 2026-12-12T21:21:21Z matched 33,844 active IDs. 4,302 had a positive numeric height or storey count. No matched shell at or below 3.2 m now has more than one mapped storey or a mapped height above 3.2 m. This check excludes nonnumeric tags.

Of 131 unmatched closed ways wholly within the authored bounds with numeric vertical data, 112 overlap an existing shell by more than 10% of candidate area, accounting for mapped holes. Of the remainder, 18 are building parts. The sole remaining candidate over 55 m², way 1576354362, failed the [earlier independent review](tirana-citywide-current-osm-crosscheck.md). No additional footprint was verified here. This screen does not establish coverage of untagged ways or unmatched multipolygon relations.

## Storey alignment in the retained centre

The legacy centre export kept total heights but omitted the OSM storey tags on ordinary shells. The December extract confirms **189** unnamed, unsplit buildings with a positive integral `building:levels`, the same ordered footprint to the centimetre and compatible total height in both maps. The reviewed set includes 31 apartment buildings, six other residential buildings, six houses, two retail buildings, two offices and 142 buildings of unspecified use. Levels range from two to 17. Direct OSM street addresses include 19 on Rruga e Elbasanit, 12 on Mustafa Lleshi, 11 on Asim Zeneli and 10 on Jul Variboba.

[Way 404972894 v8](https://www.openstreetmap.org/way/404972894/history/8) has 12 levels across 48 m. [Way 459085876 v8](https://www.openstreetmap.org/way/459085876/history/8) has ten across 38 m. Racing previously drew 14 and 11 upper window rows respectively on the fallback shell. Both renderers now reserve the entrance level and align 11 and nine upper rows with the close-detail layer. The other 187 buildings retain the game's existing 3.2 m per storey estimate. The 1,032 tagged levels give 843 upper rows across these buildings. Actual glazing, floor spacing and sill locations remain visual interpretations.

For these approved shells, Tirana 27 keeps the original wall outline at all distances. This bypasses the generic rectangular replacement that could shrink the base to 73% of its footprint. All checks leave gameplay geometry, roof heights, authored sites and the surrounding neighbourhood data unchanged. The compiler excludes unverified, changed and raised outlines, non-flat roof profiles, special models, access sites and conflicting heights. A later plan, height or tag change causes the renderer to fall back to its regular grid.

## Reproduce

The first command checks the three local exports without a regional input. For the optional source comparison, use Python with pyosmium and an Albania OSM PBF. Source updates may change the comparison. The reviewed file has SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The extract and intermediate JSON are offline review inputs only.

```sh
node webapp/scripts/audit-tirana-mapped-heights.mjs
python3 scripts/extract-tirana-height-review.py albania.osm.pbf > /tmp/tirana-heights.json
node webapp/scripts/audit-tirana-mapped-heights.mjs /tmp/tirana-heights.json
node webapp/scripts/tirana/compileCentralStoreys.mjs < /tmp/tirana-heights.json > /tmp/centralStoreyData.mjs
cmp /tmp/centralStoreyData.mjs webapp/src/games/tirana-city-source/centralStoreyData.mjs
node --test test/tiranaCentralStoreys.test.mjs
node --test --test-isolation=none --test-concurrency=1 test/tiranaReviewedBuildingHeights.test.mjs test/tiranaLandmarkHeightAudit.node.mjs
npm run test:navigation --prefix webapp -- reviewedBuildingHeights --minWorkers=1 --maxWorkers=1 --testTimeout=60000 --hookTimeout=60000
```

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
