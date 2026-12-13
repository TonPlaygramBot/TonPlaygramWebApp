# Tirana bicycle corridors

Tirana 27 and Racing now share detailed surfaces on **48 cycleways**. The [first nine](tirana-central-cycleways.md) remain in place. The new work covers 39 ways and 848 connected sections. Distances below are measured along the stored centre lines before artwork is interrupted at crossings, driveways and obstacles.

| Previous representation | Ways | Sections | Length |
| --- | ---: | ---: | ---: |
| Regional paths drawn as ordinary walking surfaces | 23 | 652 | 12.875 km |
| Central paths with flat decal strips | 16 | 196 | 6.388 km |
| **Additional detailed coverage** | **39** | **848** | **19.263 km** |

## Evidence

The review used the [Albania extract](https://download.geofabrik.de/europe/albania.html) dated 12 December 2026, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Geography © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

The offline inventory stores the surveyed way and endpoint IDs, section count, optional width, direction and SHA-256 of the ordered node chain. Each node contributes its ID and game X and Z in centimetres. The integration test compares those hashes with the actual game geometry. At Dibrës, for example, [way 674207418](https://www.openstreetmap.org/way/674207418) starts at node 1843039411 in the newer extract. Only the 59 matching sections from there to node 1840275666 receive the new finish.

The renderer reads the real vertices from the existing game layers. One owner supplies each way, with priority given to the central archive wherever both contain the same route. A missing link, wrong endpoint, restricted way, bridge, tunnel, or unsegregated pedestrian route prevents a district addition. Shared park trails and ambiguous realignments retain their previous appearance. There are no new traffic links or physical barriers.

Where tagged, the cycle-specific width takes precedence over total path width. Untagged sections retain their visual estimate or use 1.8 m. Explicit one-way sections follow the source node order. Other sections use a two-way pattern. The green surface, paint, weathering and low intermittent divider design are artistic estimates. This pass used local map data and did not establish present-day conditions from photographs.

## Presentation

The same surface and edge meshes work in both games. Crossings, stop lines, driveways, existing painted lanes, trees, transit stops, racks, street fixtures, buildings and race barriers interrupt the affected sections. The renderer centres the bicycle and arrow pattern inside each continuous run so a gap avoids cutting the symbol. Runs shorter than six metres retain the edge lines alone. The strip is divided at changes in surface elevation. In Racing an exposed section clears the existing 7.5 cm pedestrian surface.

The streaming queue builds a sparse index in batches, following the route instead of keeping every street inside a long diagonal's bounding box. The trigger is distance to actual segments, within 230 metres or 115 metres on battery. Two reusable texture materials serve all routes. A visible way needs one surface draw and at most one instanced divider draw.

On the shared map without a race ribbon the 39 additions produce 8,396 painted tiles, 25,674 surface triangles and 2,859 short divider pieces. The clearance checks skip another 1,659 tiles. Replacing the older strips reduced the citywide static decal list from 841,812 to 836,638 entries. These are geometry and inventory counts. They do not measure device frame rate.

## Local camera checks

Coordinates are game X, Y, Z in metres, with the local terrain height added to Y where needed. Labels identify the adjacent street.

| Area and source | Camera | Aim |
| --- | --- | --- |
| [Kavaja](https://www.openstreetmap.org/way/624725837) | −1080.64, 2, 113.59 | −1091.57, 0.55, 115.93 |
| [Durrësi](https://www.openstreetmap.org/way/674375274) | −383.60, 2, −235.92 | −392.67, 0.55, −242.46 |
| [Dibrës](https://www.openstreetmap.org/way/674207418) | 1550.41, 2, −1917.07 | 1540.98, 0.55, −1911.07 |
| [Teodor Keko](https://www.openstreetmap.org/way/1160388216) | −2659.79, 2, 97.47 | −2662.04, 0.55, 86.51 |
| [Dëshmorët e Kombit](https://www.openstreetmap.org/way/674375226) | 163.32, 2, 805.78 | 163.04, 0.55, 794.60 |

## Reproduction

Run the first command with Python osmium and the archived local extract. Tests use the checked-in inventory.

```sh
python3 webapp/scripts/extract-tirana-cycle-corridors.py /path/to/albania.osm.pbf
node --test --test-isolation=none test/tiranaDistrictCycleways*.test.mjs test/tiranaCentralCycleways.test.mjs test/tiranaPriorityPaint.integration.test.mjs test/tiranaStreetDetail.test.mjs
npm run test:navigation --prefix webapp -- CentralCycleways.navigation --maxWorkers=1 --minWorkers=1
```
