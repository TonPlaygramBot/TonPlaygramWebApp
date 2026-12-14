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

## Door landings and terrace levels

A second offline pass adds a short landing where the frontage has no emitted road connection. Each polygon must retain its own entrance, with a clear 68 cm centre strip at three sample depths and at least 95 cm of reach. The same building, road, path, park, tree, water, parking, boundary and neighbour exclusions apply. The landing ends in front of the store. A nearby outdoor seating record can extend it up to 6.2 m from the facade. A landing alone makes no claim that the remaining way to a particular road is walkable.

The December 2026 build retains all 1,806 original road connections and adds 898 such landings in the 3,232 eligible source frontages. Across both datasets, 364 distinct street names are recorded. Unresolved frontages keep their existing ground. The three procedural finishes share one geometry and shader. The narrow transverse border, brick pattern, terrazzo or limestone are artistic choices assigned by block.

The same generator identifies 330 possible terracotta pots at the outer jamb of a window. The square around each pot must lie inside the paved patch, away from the centre of the entrance, planting wells, benches and street fixtures. The shared layer then excludes competing counters and tables. The unblocked street view admits 305 placements. Distance caps are 24 per view or eight on battery, in one additional instanced batch. Racing omissions apply to the pad and its pot as a unit.

Near tables the renderer samples the actual ramp triangles and the game's sidewalk profile under the platform. It uses one height for the chairs, parasol, deck and seated visitors. In the unblocked city this raises 74 of 258 groups above their previous level. All placement checks run when generating the data or creating the scene. The existing collision, pedestrian navigation and vehicle rules are unchanged.

For regression checks run the commands above and inspect Mulliri at (−151.502, 314.095), Bar Kafe Moni at (462.41, −159.523) and New Bulevard at (−149.564, −984.139). The shared game map and the terrace record are the location sources. No street photography was added.

## Narrow entrances

The final pass keeps the existing 1,806 street connections, 898 landings and 330 planter candidates. It adds 75 short paved sections on previously unresolved frontages. Nine are small landings and 66 bridge narrow gaps by projecting from the entrance toward an existing pavement edge. This brings the total to 2,779 of 3,232 eligible records. The remaining 453 include entrances already over pavement and positions where clearance is uncertain.

The generator uses the window plan's last pane for a regular shop door, the offset entrance for a neighbourhood kit and the centre for axial shops. It reserves the original polygons first, retains the same road, park, tree, wall and water exclusions, and requires passage on three lines across the door at three depths. These are inferred fills from the existing game map. They do not add collision or routing data. See [shop schedules](tirana-shop-hours.md) for the separate storefront presentation.
