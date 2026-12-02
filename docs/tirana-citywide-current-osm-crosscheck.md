# Cross-check of current mapped height and levels

Checked the closed-building-way subset of [Geofabrik's Albania extract](https://download.geofabrik.de/europe/albania.html), replication timestamp 2026-12-01T20:58:13Z, SHA-256 `e54cd9b3ccc8b4b9d4b67273ace324e343b8ee4afc88d28a9a6a112b44d595dd`, against the same two exact main world exports.

Within the active cells and the authored game bounds, 4,266 valid standalone building ways had numeric height or floor-count tags. Of those, 4,060 were within two metres of existing geometry and 205 were under 55 m². One way cleared those checks and the mapped circulation filter: [OSM way 1576354362](https://www.openstreetmap.org/way/1576354362) in the Abdyl Frashëri area, with `building:levels=1` and no height. It did not match an independent Microsoft outline at intersection-over-union ≥ 0.55. Do not add a standalone shop shell based on this record alone. This strict check excludes relations, parts, nonnumeric values, and ways lacking height/level tags; it does not establish that no new buildings exist.

Next: verify active-cell leads against dated orthophoto and ground views, then import only anchored, separate structures with supported vertical dimensions and verified road, footpath and racing clearances. No new buildings, visuals, or collisions were changed or released by this audit.
