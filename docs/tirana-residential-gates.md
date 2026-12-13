# Courtyard gates and metal railings

The shared Tirana 27 and Racing yard layer now keeps both folded driveway leaves visible as the camera moves between detail levels. Close views show hinges, lower panels and slatted, panelled, lattice or upright ironwork. A second pedestrian gate replaces part of the adjacent wall on suitable frontages. Its handle faces the street and the garden stays on the other side. Narrow plots and a seeded share of wider properties retain a single entrance.

The 5,734 existing gates keep their original centre and open passage of at least 1.4 m. The smaller side gate is closed decorative scenery. Navigation, collision, road clearances and custom circuit exclusions are unchanged. The designs are procedural variations on the [existing residential plot data](tirana-residential-street-pass.md), derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. They do not establish surveyed parcel positions or real addresses.

## Coverage and rendering cost

| Metric | Before | After |
| --- | ---: | ---: |
| Driveway pairs visible in distant yard cells | 0 | 5,734 |
| Separate pedestrian gates | 0 | 4,530 |
| Planted frontages | 3,974 | 3,974 |
| Box instances per 10 m of near yard edges | 42.53 | 49.51 |
| Box instances per 10 m of distant yard edges | 4.42 | 4.42 |
| Triangles per close metal railing bay | 252 | 252 |

Counts cover the complete source list before streaming and race exclusions. The 4,530 secondary entrances occupy 2,374 streaming cells, including 3,148 plots with gardens. Their door widths are 0.96, 1.04 or 1.12 m. `yardGatePlan.mjs` keeps the previous garden random sequence and reserves at least 1.25 m of wall on the outer side of each door.

Instance density uses the entire 240,640 m of edge spans including the central openings. It counts the boxes from `paintYard`, excluding house façades, garden foliage, approach paving and roofs. The existing distant budget of nine boxes per frontage still covers the gate leaves by folding the outer piers into the wall silhouette. The new metal pickets use the existing instanced material with faceted tops and alternating heights. Their lower ends are embedded in the base rail. These additions require no extra per-frame updates, textures, lights or draw calls.

## Verification

Run from the repository root with the webapp dependencies installed.

```sh
node --test --test-isolation=none test/tiranaResidentialGates.test.mjs test/tiranaResidentialYardArt.test.mjs test/tiranaResidentialYardGarden.test.mjs test/tiranaBoundaryFinishes.test.mjs test/tiranaResidentialYardStreaming.test.cjs test/tiranaYardEntrance.test.mjs test/tiranaResidentialYardArbours.test.mjs
```
