# Fitting Tirana street edges to buildings and perimeter walls

The shared street renderer uses the existing map from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, with the project's reviewed surfaces and terrain. These are local mesh corrections. They do not establish current property boundaries, change the road network or move collision volumes.

## Asphalt

Tirana 27 and Racing reuse the paving layer's 32 m ground-floor index. The index is built in cancellable steps of 256 buildings as the first district streams, after the immediate opening preview. A settled flat asphalt strip can yield the outer fifth on either side to the intersecting building. The protected part follows the mitred ends and keeps at least 60% of nominal width with a minimum of 2.4 m on ordinary roads. Narrower lanes keep their current geometry.

A footprint reaching the protected part is ambiguous. The renderer leaves the whole footprint alone. Elevated floors, courtyard holes, explicit paths, cycleways, roads on other levels, bridges, covered ways, hillside tessellation and the short-lived opening preview remain outside this cut. The existing junction cutter keeps road shading coordinates and shares cut vertices. Its fast path for paired bends requires clockwise rings because adjacent building outlines may also share two corners.

## Footpaths and gates

Each renderer supplies the mapped perimeter spans that survived its own exclusions. For a 240 m pavement cell we query adjacent wall cells too, since a span may straddle a seam. Solid walls claim only their shafts. Open railings claim the common core of their posts in both detail levels. Ends use half posts. No mask joins spans across a gate or fills the open space below railings.

Raised sidewalks and low aprons yield to these masks after road, channel, building and mutual pavement cuts. Explicit walking paths keep their mapped coverage. The estimated residential gate layer is separate from the mapped wall plan.

## Reproduction

From the repository root run the following with the webapp dependencies installed.

```sh
node webapp/scripts/tirana/auditStreetEdgeFit.mjs
(cd webapp && node_modules/.bin/vitest run --maxWorkers=1 --minWorkers=1 --testTimeout=600000 streetEdgeFit.navigation.test.ts pavingPartition.navigation.test.ts StreetGround.navigation.test.ts sidewalkLevels.test.ts)
```

The audit uses the base map before race-specific exclusions. It compares strips after intersection trimming, then tests the fitted geometry against the same selected building and footing masks using polygon subtraction. Areas sum individual plan-view polygons in square metres. They do not measure unique land area or claim every mapped conflict is resolved.

| Measure | Local dataset based on 899ff1d1 |
| --- | ---: |
| Non-walking strips inspected after basic filtering | 70,263 |
| Changed strips | 5,003 |
| Affected 960 m streaming districts | 75 |
| Distinct nonempty road names on changed strips | 871 |
| Asphalt overlap removed | 14,013.21 m² |
| Indexed triangles in changed strips, before → after | 72,395 → 118,349 |
| Changed 240 m paving cells | 44 |
| Raised paving removed at footings | 1.86 m² |
| Low aprons removed at footings | 5.76 m² |
| Rechecked overlap at selected building edges, before Float32 upload | < 0.001 m² |
| Rechecked overlap at selected perimeter footings, before Float32 upload | 0 m² |

Paving examples include Bulevardi Gjergj Fishta, Bulevardi Zhan d’Ark, Rruga e Kavajës, Rruga Dritan Hoxha, Rruga Todi Shkurti and Rruga Mihal Grameno. Four individual strips on Komuna e Parisit, Nikolla Jorga and Emin Duraku were also sampled from the render buffers. In paving cell `-18:3`, Float32 triangles reduced the measured contact from 0.0067904 m² to 0.0000013 m². Precision at that scale differs from the polygon audit.

The additional 45,954 asphalt triangles are distributed across the map. Nearby districts stream independently, and the existing batching limits still apply. More triangles can cause additional batch flushes. No extra surface material, asset download, per-frame clipping or light is introduced. Full-scene frame times on physical devices remain unmeasured.
