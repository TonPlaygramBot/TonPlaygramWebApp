# Free Protest at Toptani

The scenery layer follows the central Tirana building polygons already used by city rendering and collision. The twenty visible segments of [Toptani Shopping Center](https://www.openstreetmap.org/way/177186612) face Shëtitorja Murat Toptani and Rruga Xhorxh W. Bush. The mall name uses the same promenade frontage selected in `businessSignRegistry.mjs`. The pale panels, angled returns and tall openings follow the [operator reference recorded in the landmark catalogue](tirana-landmark-expansion.md). The shared Toptani window model trims partial bays at turns so that sills fit their own wall.

Two photographs on Wikimedia Commons informed the appearance of the shopping centre.

* [Sharon Hahn Darlin, 2 January 2023](https://commons.wikimedia.org/wiki/File:Tiran%C3%AB,_Albania,_2_January_2023_-_Round_stonework.jpg), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The promenade view shows blue glazing, seafoam spandrels, narrow dark mullions, pale green lower panels, entry doors, slim posts and a light rectangular planter.
* [Ivanbranco, 18 June 2024](https://commons.wikimedia.org/wiki/File:Toptani_Shopping_Center.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). A different mall entrance shows stepped reveals and coral TOPTANI lettering on black. These details inform the estimated promenade portal. Its opaque 14.2 × 2.24 m fascia encloses the existing game sign, including its edges.

The three other names use the retained OpenStreetMap commercial projections.

| Business | Source node | Building | City coordinates (x, z) |
| --- | --- | --- | --- |
| Hanover | [6841226789](https://www.openstreetmap.org/node/6841226789) | 409325635 | 368.264, 6.736 |
| Cartolandia | [12104235543](https://www.openstreetmap.org/node/12104235543) | 409325635 | 381.776, 14.453 |
| London Hotel | [3878115691](https://www.openstreetmap.org/node/3878115691) | 660616285 | 411.418, 24.234 |

The western part of building 409325635 uses the pale arches, balustrades, dark curved awnings and uppercase HANOVER lettering visible from Abdi Toptani. Two Panoramax photos by IrdiIs on 13 February 2026 show the [corner](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56/items/f5ff57db-70c7-4fb6-9e90-8475a3f7d323) and [wider street](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56/items/4a2fa7cb-ee74-40b6-8951-f5e24a81d23a). The photographs are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They served as visual references only. The view does not establish the promenade-facing mall shop names.

Geography and businesses © OpenStreetMap contributors, ODbL 1.0. Coordinates refer to the project’s estimated wall mounts. The sign plates sit 10 cm farther out. The neighboring buildings 409325655 and 409325663 have unbranded windows. Shop displays, typefaces, finishes, canopy dimensions and narrow thresholds are artistic interpretations. There are no embedded photographs, new Google Street View observations or street signs for interior mall tenants.

The new static mesh has 7,636 triangles, 16-bit indices and a single 1024 × 1024 canvas atlas. It adds one opaque draw in the main pass. The group stays in city coordinates and reuses its geometry until scene teardown. There are no additional colliders, light sources or per-frame texture updates.

The existing Kalaja paving mesh now has 301 triangles. The curved corner and the recessed frontage meet the walk at its existing height. Two narrow links cross the planted verge to the opposite shops. The retained tree locations stay open. The pavement layout and threshold widths are estimates fitted to the mapped walls.

Run the focused geometry, source alignment and disposal tests from `webapp`.

```sh
node_modules/.bin/vitest run --config vitest.navigation.config.mjs src/games/tiranastreets-november/revolucion/toptaniFrontages.navigation.test.ts --maxWorkers=1 --minWorkers=1
node_modules/.bin/vitest run --config vitest.navigation.config.mjs src/games/tiranastreets-november/revolucion/waterFleet.navigation.test.ts -t paves --maxWorkers=1 --minWorkers=1
```
