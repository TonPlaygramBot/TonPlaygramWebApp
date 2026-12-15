# Three additional apartment footprints in Tirana

The December 2026 [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) supplied the complete way rings. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Replication time 2026-12-12T21:21:21Z, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Coordinates use the existing city origin, projection and centimetre rounding. Both games use the same rings for the streamed neighbourhood and world geometry.

| Nearby road | OpenStreetMap way and version | Esri World Imagery zoom / row / column | Estimated visual height |
| --- | --- | --- | --- |
| Hasan Ceka | [1573773758 v1](https://www.openstreetmap.org/way/1573773758/history/1) | 17/48979/72747, 18/97959/145494–145495 | 16 m |
| Kolë Popa | [1576298693 v1](https://www.openstreetmap.org/way/1576298693/history/1) | 17/48984/72758, 18/97968/145516 | 16 m |
| Ali Visha | [1576453334 v2](https://www.openstreetmap.org/way/1576453334/history/2) | 17/48986/72758, 18/97972/145517 | 19.2 m |

The street names are orientation aids. [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) was inspected on 15 December 2026 to cross-check the presence of roofs. Local acquisition dates are unknown. Imagery was not traced or redistributed. No address, current tenant, facade identity or construction date was inferred. The OSM tag on all three ways is `building=apartments`. The rounded end of the Ali Visha footprint follows the vertices of the updated OSM way.

## Vertical uncertainty

None of these ways has a measured height or a tagged level count. The game uses the median of the five nearest existing apartment buildings with explicit positive OSM floor counts within a 225 m footprint-to-footprint distance, converted at the existing scale of 3.2 m per storey. This was calculated offline. The estimates remain marked `visual_estimate`, with no floor count added to OSM tags or game metadata. All three use generic residential finishes. Revisit the height estimates when mapped levels or verifiable street photography become available.

## Scope and checks

The review compared 120 closed building ways with absent IDs and 52 relation components against the existing world. The three additions above cleared the checks in `test/tiranaReviewedApartmentWays.test.mjs` for nearby structures, streets, paths, parks, water, yard rows, boundary panels and all 20 urban race routes. No changes to road alignment or the routing graph were required.

Other leads were withheld where evidence was ambiguous. Examples include the northeastern site 1576388298 with unclear roof correspondence, southern sites 1572368036 and 1572368038 with incomplete or uncertain roof coverage, and the partially built complex near Rruga e Dashurisë. This review covers the listed buildings only.
