# Joined road markings in Tirana

The bend at Rruga Luigj Gurakuqi (545.71, −208.36 in the local game frame) exposed three different problems. The white line stopped one metre before each source endpoint. The green cycle lane and its borders were independent rectangular stamps whose offset centres diverged when the road turned. A second white road stripe occupied the edge of that same lane.

## Changes

The white edge paint now follows the shared asphalt join from `roadSurfaceCore.mjs` where both original samples reach the node. The join skips branches, protected paint, excluded regions, buildings and missing samples. It keeps the former ends at separate ways, street mouths and unconfirmed connections. Contiguous samples on each side of a segment are combined after the clearance checks. Dashed centre markings are unchanged.

The painted cycle strips follow their source way, node order, side, direction, width and lateral offset. A bisector joins both edges of each strip. The new corners can project at most two metres or 40% of either segment. Only matching on-road lanes own the corresponding white shoulder. A nearby independent path has no effect on it. The map positions and widths are unchanged, including the existing estimated lane widths. Source data © OpenStreetMap contributors, ODbL.

Three.js receives two slopes per instance on edge, cycle-bed and cycle-edge batches. The material positions the corners of the existing plane before weathering and terrain projection. Crossing and race clearances use the full extent of each skewed marking. Rendering keeps the existing instance limits, draw batches and resource lifetime. The nearby query reuses indexed rows and compares squared distances.

## Checks on the shared map

| Measurement | Result |
| --- | ---: |
| White edge samples after the original clearance checks | 642,856 |
| Samples replaced by the existing cycle border | 1,049 |
| Samples combined with a contiguous neighbour | 401,226 |
| White edge instances retained in the city index | 240,581 |
| Joined pairs of white edge ends | 41,443 |
| Lane bends with matched cycle offsets | 92 |
| Other matching cycle path bends | 256 |
| White edge instances in a 220 m radius at the bend | 681 of 1,200 slots |

The [local street joins](tirana-arterial-joins.md#local-streets) connect 26,993 additional pairs, up from 14,450. The sample, cycle ownership and white edge instance counts are unchanged. The cycle counts are measured before individual crossing and visibility cuts. The index figures measure geometry and selection workload. They do not measure frame rate, total visible city area or actual on-street markings.

Reproduce the counts using `node --test --test-isolation=none test/tiranaPaintJoins*.test.mjs`. Run `npm run test:navigation --prefix webapp -- PaintJoins.navigation PriorityStencils.navigation CrossingApproaches.navigation CentralCycleways.navigation` to test Three.js batches, cap resets and race exclusions.
