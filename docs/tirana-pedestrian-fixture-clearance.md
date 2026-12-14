# Pedestrian clearance and street lamp ownership

The carriageway guard intentionally ignores walking ways. That left a blind spot in both Tirana 27 and Racing. The city-completion layer also drew a dark pole on top of the illuminated fixture at **804 identical OSM node IDs**. Racing built a rectangular collider and a cylinder at the same site.

The clearance compiler uses the existing world projection, the road-detail crossing reservations, cycle strips and the fixed locations in the project. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The pole catalogue comes from the archived September 2026 urban extract. The crossing reservations include later Geofabrik revisions documented in [Crossing approaches](tirana-crossing-approaches.md).

## Scope

* Ground-level walking and cycling ways reserve their modelled width with capped ends. Bridge, tunnel and nonzero-layer ways are excluded. Each crossing reservation extends 1.9 m into the modelled sidewalk. That dimension follows the regular 3.8 m apron in the road renderer.
* A mapped lamp can be rendered by UrbanLighting or the static kit. The active lamp takes precedence. A standalone catalogue keeps one static copy because that view has no active lights. Racing uses one full-height cylinder for each active pole. The original collision footprint stays with the standalone street objects where required.
* The offline checks reserve existing trunk, bench, shelter, route post, guide sign, road sign, taxi stand and fixture locations. They use conservative ground radii, including 19 cm for standard pole hardware and 23 cm for a boulevard crown. The existing 17 m spacing rule for estimated lights now also respects static mapped poles. Street object rejection runs after the original spacing pass to avoid seeding an unreviewed replacement.
* A map pin can intersect an estimated game footway. The model withholds the conflicting lamp and retains the source record for review. Only procedurally spaced row and area trees are subject to tree suppression. No individually mapped trunk moves or disappears in this change. A pin and an estimated path width cannot determine the real curb line or the location of a tree pit.

## Inventory in this revision

The two lamp catalogues contained 13,722 active entries and 1,185 static entries before clearance. Of the 804 duplicate node IDs, 667 now have one owner and the remaining 137 overlap reserved space. Across both catalogues, 183 distinct mapped sites and 526 inferred sites are withheld. The game keeps 13,058 active lights and 336 static poles. These totals describe the shared registry before track and camera culling.

Of the 664 rejected active light entries, 611 intersected a walking or cycling corridor, 6 intersected a crossing, 28 conflicted with another fixture or trunk and 19 fell within the existing spacing allowance of a static mapped pole. Each entry counts only at its first conflict.

The same checks withhold 492 of 5,534 generated street objects with collision volumes and 12 of 2,070 inferred tree sites. Existing signs, benches, bus and taxi stops are exclusion references. This check does not certify their as-built placement.

## Checks

Run these commands from the project root with Node 24. Rebuild after changing roads, buildings, fixtures, tree placements or the transit catalogue. The game consumes only the compiled keys. No crossing index or reference imagery is downloaded at runtime.

```sh
node webapp/scripts/tirana/compileStreetClearance.mjs
node webapp/scripts/tirana/compileStreetClearance.mjs --check
node --test --test-isolation=none --test-concurrency=1 test/tiranaStreetFixtureClearance.test.mjs test/tiranaCityCompletionRuntime.test.mjs
```

The regression at Rruga Luigj Gurakuqi checks the actual instanced meshes at [node 4637479769](https://www.openstreetmap.org/node/4637479769). The walk test also covers the previously inferred pole at local X 18.28, Z 160.52 on Bulevardi Dëshmorët e Kombit. These are checks against the game geometry. They cannot verify today's physical condition of either street.
