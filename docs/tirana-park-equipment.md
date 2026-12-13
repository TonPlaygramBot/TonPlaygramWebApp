# Park seats and play areas in Tirana 27 and Racing

The two games share 214 park seats and 74 play areas in the outdoor attraction layer. The old layer placed the same furniture at each centre and built a mesh per paint colour and site. Nearby paths, trees and seats could overlap. These fittings now use up to four instanced meshes with a shared material. Both games use the existing local terrain shader. The seated area has a jointed stone base, wood slats and bent metal arms. The play areas have coloured safety surfaces. Grass clumps stop at the edges of the pads.

## Locations

The existing mapped park and playground polygons and road data come from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The spots, orientations, colours and equipment are authored estimates inside these boundaries. No new imagery or externally sourced models are included. The fittings are static scenery with no new road, collision or gameplay rules.

The compiler checks 301 existing anchor candidates across 358 source records. It leaves 12 sites to the dedicated Lana and square layers and skips one park where no safe seat pad fit. It repositions 58 candidate centres within their recorded polygons, preserving the source IDs. Each seat or play area faces a nearby road or path, falling back to the nearest edge of the polygon. Across both sets of anchors it checks road margins, paths, water, buildings, canopy trunks, city fixtures, other seats and the Rinia flower beds. The resulting table stores the source way, centre, rotation and required clearance.

| Kit | Sites | Required radius |
| --- | ---: | ---: |
| Seat | 214 | 1.2 m |
| Tower with slide and seesaw | 46 | 3.1 m |
| Double swing | 24 | 3.1 m |
| Compact seesaw | 4 | 1.75 m |

The scene keeps at most 24 fittings within 360 m or 10 within 160 m on battery. Racing excludes the entire pad where it meets the track. The visual selector responds to camera movement and quality changes and reuses the buffers on return. Entrances and exits in the navigation graph are unchanged.

## Reproduction

Run from the repository root with Node.js 24.

```sh
node webapp/scripts/fit-tirana-parks.mjs
node --test --test-isolation=none test/tiranaParkAttractions.test.mjs test/tiranaParkFittings.test.mjs test/tiranaRiniaGardens.test.mjs test/tiranaSquareGardens.test.mjs test/tiranaDurresGardens.test.mjs
npm run test:navigation --prefix webapp -- MappedParkLife RiniaGardens SquareGarden DurresGardens --maxWorkers=1 --minWorkers=1
```

For visual inspection in game coordinates, the two Rinia play areas are near (−167.915, 390.093) and (−36.222, 358.850). The Rinia seat is at (−37.341, 279.760). These are rendering coordinates in the game map.
