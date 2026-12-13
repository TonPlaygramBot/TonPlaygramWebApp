# Marked crossings and pavement finish

The shared street layer reads the [archived OpenStreetMap data and licence](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). This pass preserves the street geometry, traffic rules, collision and existing signal and boulevard crossing layouts. It adds no imagery, external textures or network calls.

Of 99,544 road records, 83 walking segments carry explicit zebra tags across 33 ways. The layer accepts 35 carriageway crossings on 24 of those ways, for 210 paint instances in the existing crossing batch. A divided street can account for two crossings. Coverage includes Rruga e Dibrës, Bulevardi Bajram Curri and Rruga Muhamet Gjollesha.

* Require matching node identifiers and coordinates on both walking arms and both asphalt arms. Reject unsupported grades, ambiguous branches, tight bends and excessive skew.
* Check nine sample points per stripe against the road strips and check clearance from buildings, existing crossings and signals. Keep the whole run or omit it. Racing also omits runs that touch its track ribbon.
* Use the walking way's width within display limits. The stripe dimensions, worn paint, kerb chips and pavement staining are artistic approximations. The archive cannot confirm current wear or recent street changes.

The kerb finish applies to 32,713 candidate segments with 1,245 distinct non-empty street names in 226 cells measuring 500 metres on each side. These figures precede footprint clipping, near-field limits and visibility culling. The material retains the original sidewalk exclusions. Fine weathering fades as a pixel covers more of the street.

Run `node --test test/tiranaTaggedCrossings.test.mjs` from the repository root to check the shared geometry and source evidence.
