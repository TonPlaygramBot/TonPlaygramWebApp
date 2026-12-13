# Residential roof shapes in Tirana 27 and Racing

The shared [residential yard layer](tirana-residential-street-pass.md) now fits a tiled roof on 3,869 of the 5,734 gated homes in each map, up from 3,312. These are visual interpretations of low-rise placeholders. The footprints come from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The roof style, pitch, colours and equipment at each address are procedural estimates.

| Roof shape | Homes in each map |
| --- | ---: |
| Long or short hipped ridge | 2,205 |
| Pyramid on a nearly square plan | 700 |
| Two slopes with rendered gable ends | 407 |
| Hip fitted to a skewed or recessed outline | 557 |

At close range 537 roofs carry framed skylights and 417 carry solar hot-water collectors with horizontal tanks. Collectors face the southern half of the sky. Each unit fits within one roof triangle and leaves the chimney slope clear. The clay texture adds small variations in fired colour and grain. Both levels of detail keep the same roof outline and gutter height.

## Coverage and constraints

The counts use the compiled gates before view-distance and race-ribbon exclusions. To reproduce the roof counts, key the rows with a positive gate width in `RESIDENTIAL_YARD_ROWS` by `row[7]`. For each building `b` in either game's `WORLD.buildings`, look up the matching gate by `hash(b.id)` from `placementCore.mjs`. Count the defined results of `yardRoofFor(b, gate[7], gate)` by `style`.

A recessed home needs an interior point with an unobstructed line to every edge. The fitter clips the site's envelope against each wall, finds clearance for the pitch and checks the entire ring winds once around the peak. The returns therefore meet at a valley without projecting a ridge across a missing wing. Deep U-shaped plans and courtyards remain unchanged. Recorded height or roof information, holes, building parts and multi-polygons exclude a site. The scan of both worlds found no new roof on a building with dedicated rooftop access.

The renderer merges geometry into the existing terracotta batch. A skylight adds 16 triangles and a collector adds 64 at close range only. No new textures, materials, lights or draw calls per house are required. The shared cell lifecycle, navigation, terrain and collision data stay unchanged.

## Verification

From the repository root, run

```sh
node --test test/tiranaResidentialRoofForms.test.mjs test/tiranaNeighbourhoodRoofs.test.cjs test/tiranaResidentialRoofline.test.mjs test/tiranaResidentialScreens.test.mjs test/tiranaResidentialYardStreaming.test.cjs
```

For visual review, the gate near world coordinates (−3349.25, −926.97) serves an eight-corner building, ID 332164411. The gate near (−3253.945, −1297.805) serves a gabled building, ID 331545867. Inspect the roof from above and both sides as the camera crosses the near-detail boundary.
