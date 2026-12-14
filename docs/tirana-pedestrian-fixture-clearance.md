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

The shared model now withholds 1,704 of 5,536 generated street objects with collision volumes and 12 of 2,070 inferred tree sites. The previous revision withheld 492 of 5,534 objects. The generator now tests rotated hardware against the same 1.2 m inner sidewalk strip as the terrace checks, including the 2 cm asphalt mask and corners. For example, a procedural planter centred 1.72 m beyond the road edge with a 62 cm half-depth left only 1.10 m. The exclusion applies to rendering and collision. The 1.2 m figure is a game clearance target. The check cannot establish the real width of a sidewalk.

## Street signs and public bicycle parking

The street name generator reserves the modelled seating and transit footprints around each 12.6 cm pole socket. For example the paired Rruga Mihal Popi and Rruga Mustafa Qosja sign was 43 cm from the centre of [bench 11084362200](https://www.openstreetmap.org/node/11084362200). Its new mount remains at the same junction. The streets retain all 1,524 names on 4,455 mounts. Signs and their orientations are authored. The generator does not move any mapped bench, stop or tree.

The local [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) has replication time 2026-12-12T21:21:21Z and SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The transit extractor yielded 469 candidate bicycle parking points with explicit public access, outdoor uncovered use, positive capacity and a supported hardware type. Kavaja, 9-Katëshi and transit retain ownership of their existing sites. Further checks cover the complete rotated model footprint, modelled streets, footways, crossings, commerce, water, walls, parking and fixed furniture.

The shared parking kit admits 48 additional sites in 23 one-kilometre grid cells. The input carries 370 bicycle places. Their original 3D models consist of 301 wheel loops at 39 sites and 36 stands at nine sites using two places per stand, rounded up per site. All coordinates retain the projected source pin to the millimetre used by the extractor. These are model units and do not imply survey precision. Spacing, angle along the nearest street, ground offset and hardware appearance are visual approximations. Runtime tree and race exclusions can hide a complete site. This furniture is decorative like the existing Kavaja kit.

Review the three stands at [Bulevardi Zogu i Parë](https://www.openstreetmap.org/node/11129846682) from local XYZ `(-92.553, 1.5, -417.218)` facing `(-98.074, .46, -416.07)`, or see the eight wheel loops by [Rruga Abdyl Frashëri](https://www.openstreetmap.org/node/11163951137) at `(-122.743, .23, 930.179)`.

## Checks

Run these commands from the project root with Node 24. Rebuild after changing roads, buildings, fixtures, tree placements or the transit catalogue. The game consumes only the compiled keys and admitted rack placements. No crossing index or reference imagery is downloaded at runtime.

```sh
# Run the following two lines only when re-extracting the committed public rack candidates.
python3 webapp/scripts/tirana/extract_transit.py "$PBF" > /tmp/tirana-transit.ndjson
node webapp/scripts/tirana/extractPublicRacks.mjs "$PBF" /tmp/tirana-transit.ndjson

node webapp/src/games/tirana-street-detail/compileStreetNames.mjs
node webapp/scripts/tirana/compileStreetClearance.mjs
node webapp/scripts/tirana/compileStreetClearance.mjs --check
node --test --test-isolation=none --test-concurrency=1 test/tiranaStreetFixtureClearance.test.mjs test/tiranaCityCompletionRuntime.test.mjs test/tiranaStreetNames.test.mjs test/tiranaKavajaRacks.test.mjs
npm run test:navigation --prefix webapp -- CityBicycleParking
```

The regression at Rruga Luigj Gurakuqi checks the actual instanced meshes at [node 4637479769](https://www.openstreetmap.org/node/4637479769). The walk test also covers the previously inferred pole at local X 18.28, Z 160.52 on Bulevardi Dëshmorët e Kombit. These are checks against the game geometry. They cannot verify today's physical condition of either street.
