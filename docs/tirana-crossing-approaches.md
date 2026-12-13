# Tirana pedestrian approaches and traffic calming

Tirana 27 and Racing use the same street detail compiler. The shared city now has **122 additional painted crossings on 85 named streets**, with two transverse lines per crossing. Beyond the crossings, 27 short bumps and 9 groups of rumble strips appear on 19 named roads. Counts describe the shared city before camera and race-route exclusions.

## Evidence

Source data comes from the local Geofabrik Albania extract of 12 December 2026, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Both extraction scripts require the same SHA-256 checksum.

```
93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf
```

Within the urban cut, 2,332 nodes carry `highway=crossing`. The map explicitly records no tactile paving on 1,210 nodes and lacks that tag on 1,121. The one positive [Grigor Heba node](https://www.openstreetmap.org/node/5177841400) sits where intersecting in-game road surfaces overlap the proposed approaches. No tactile tile was placed there. A missing tag is not proof that a site lacks tactile paving.

| Source category | Candidates | Rendered |
| --- | ---: | ---: |
| Named asphalt street with explicit markings and no specified pattern | 270 | 122 |
| Short bump | 44 | 27 |
| Rumble strip | 14 | 9 |

The 122 crossings span all quadrants relative to the game origin, with 47 northwest, 33 northeast, 31 southwest and 11 southeast. A kerb tag confirms a lowered approach at one of them. Other approaches retain the existing kerb rules. [Gramoz Pashko node 4621152918](https://www.openstreetmap.org/node/4621152918) carries both zebra and bump tags, so the crossing takes priority over the road profile.

## Rendering choices

Each site requires two straight, compatible asphalt arms meeting at the exact projected coordinates with a matching street name. Where the game retains node IDs both arms must match the source ID. Road profiles always require the ID. Side streets, overlapping approaches, conflicting signs and arrows, buildings and route exclusions can veto a complete site. Shoulder, centre and cycle paint use the same reservations. Existing zebra markings and priority stencils keep their original allocation.

The paired white lines represent confirmed paint of unspecified pattern. Their proportions and the black and yellow ribbed profiles with inlaid reflectors are original visual interpretations. Dimensions, colours and condition have not been verified from current street imagery. Short profiles have a curved crown and each rumble group has five raised strips. These are scenery only. The road graph, vehicle suspension and collisions stay unchanged.

Crossing lines reuse the existing white paint batch. The reusable bump and strip geometries add at most two instanced batches, with 648 and 110 triangles per visible site respectively. The shared city now contains 836,665 road-detail entries after trimming overlapping paint. District cycleway geometry remains at 8,396 tiles and 25,674 faces.

## Reproduction

Use Python with osmium for extraction. Run from the repository root.

```sh
python3 webapp/scripts/extract-tirana-node-zebras.py /path/to/albania.osm.pbf
python3 webapp/scripts/extract-tirana-road-bands.py /path/to/albania.osm.pbf
node --test --test-isolation=none test/tiranaCrossingApproaches*.test.mjs test/tiranaNodeZebras.test.mjs test/tiranaTaggedCrossings.test.mjs test/tiranaDistrictCycleways.integration.test.mjs test/tiranaPriorityPaint.integration.test.mjs test/tiranaStreetDetail.test.mjs
npm run test:navigation --prefix webapp -- CrossingApproaches.navigation NodeZebras.navigation PriorityStencils.navigation --maxWorkers=1 --minWorkers=1
```

Use local X, Y, Z metres and add terrain height at each point for visual checks.

| Location | Camera | Target |
| --- | --- | --- |
| Hoxha Tahsin | 1026.16, 2.25, −556.39 | 1033.56, 0.45, −559.73 |
| Dritan Hoxha | −1956, 2.25, −1098.48 | −1962.84, 0.45, −1102.87 |
| 4 Dëshmorët | 651.9, 1.65, −823.02 | 655.74, 0.30, −826.90 |
| Gramoz Pashko | 1748.33, 1.65, 1010.21 | 1743.63, 0.30, 1012.98 |
| Unaza e Madhe | −112.68, 1.65, 2453.51 | −107.30, 0.30, 2454.41 |
