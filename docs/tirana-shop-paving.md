# Shop thresholds and adjoining pavements

The commercial fronts and the road network have different source geometry. This left strips of grass on the approach to shop doors, including the row on Luigj Gurakuqi. The shared street layer in Tirana 27 and Racing now draws short pedestrian connections on the existing urban datum.

## Placement

The offline builder projects the shop normal onto a long edge of the same pavement polygon used by UrbanRoadCells. It looks up to nine metres in front of the entrance and follows the angle of that edge. Neighbouring bays on the same wall can share a joint. The builder prefers a public street edge over a parallel path and removes existing paving from the inferred strip.

The exclusions include road surfaces, buildings, parking, parks, planted ground, water polygons, channel margins, perimeter walls and yard panels. A nearby tree or shrub cuts a square planting well. The kart route reserves the entire radius of each patch at runtime. Narrow fragments without a joint to the pedestrian edge are discarded. Some doors therefore retain open ground. No road, routing, player movement, collision or elevation data changes.

The stone size, colour and all extension geometry are inferred art. The placement relies on existing shop, building, tree, water and street records, including data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. Neither the presence of paving nor the accessibility of any real entrance is surveyed here.

## Rendering and verification

A single indexed mesh streams up to 124 nearby entries at full detail or 46 in battery mode. The same attributes are reused after moving six metres or changing quality. The fragment material tiles in facade-local metres. Geometry fits the existing shop datum to the low path or raised pavement edge. Ground outside the urban datum is excluded.

Use the original map registries with Node 24 from the repository root. No external downloads are needed after installing the project dependencies.

```sh
node webapp/scripts/tirana/compileShopPaving.mjs
node --test test/tiranaShopPaving.test.mjs
npm run test:navigation --prefix webapp -- ShopPavingLayer --minWorkers=1 --maxWorkers=1
```

For visual checks, use the game camera at (313, 2.3, −142) facing (342, 0.6, −150) and a 58 degree vertical field of view. Look for joints by the shop windows and a continuous verge at the adjacent cycling lane.
