# Tirana 27 and Racing streets and yards

## Coverage

Both games use the same visual layer in `WorldEnhancements`. Existing road coordinates, navigation, collision, gameplay, reference buildings, city cameras and racing lines are unchanged. The new walls and ornamental gate leaves are scenery. The open passages have no door interaction or locking logic.

| Layer | Shared coverage before local streaming |
| --- | ---: |
| Existing mapped wall and fence panels with updated finishes | 978 |
| Complete modeled yards | 3,318 |
| Additional frontage-only walls where return walls do not fit | 2,416 |
| Total gated fronts | 5,734 |
| Distinct mapped street names for those fronts | 835 |
| Paved approaches toward the street | 4,825 |
| Modeled house entrances matching a façade bay | 4,769 |
| Planted frontages, including 2,254 with flowers | 3,974 |
| Hipped tile roofs on ordinary shells with no recorded roof or height | 3,312 |
| Apartment entrances and ground-level grilles | 223 and 313 |
| Road and walking segments receiving a new fallback finish | 40,013 and 14,680 |

Map geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The yard data derives from the two existing map snapshots and is available under the same license. All new models, textures and material effects are generated locally. There are no new asset downloads.

## Where the model makes assumptions

The 978 mapped panels remain on their source lines. The additional yards are a separate artistic approximation. No property survey, real gate design or private address is claimed. Of the 5,734 hosts, 294 have a residential building tag. The remaining 5,440 are compact generic low-rise buildings beside mapped residential streets. Some generic buildings may serve other purposes. The 15,688 new segments represent about 221 km of modeled boundary after subtracting the openings. This figure excludes existing barriers and does not measure kilometres of road.

The planner tries a complete enclosure first. It keeps just the street wall where there is a clear frontage but insufficient room on other sides. It rejects ambiguous hosts, trade frontages, authored sites, overlaps, blocked approaches and unsuitable terrain. The offline pass checks both worlds, walking routes, actual track triangles and all 20 race routes. A custom ribbon is rechecked locally before drawing. Some properties and streets intentionally remain undecorated.

Original house detail uses four families of finishes, with limewash, masonry, iron lattice, horizontal slats, gate hardware, a threshold, weathering, and light tied to the city night cycle. Doors replace or sit between generic painted bays. Existing authored house doors take precedence. The tile hip is restricted to simple four-sided shells with unknown height and roof. The return below the eaves joins the base shell while its façade detail is still loading.

## Streaming and streets

The yards use the existing 72 m grid. The gate and its return walls stay together. Two batches of cells at most are built or replaced per update. Walls share one instanced geometry and one packed weathering texture. Each active block adds at most one merged tile roof mesh and one near garden mesh. Distant cells omit the gardens, hardware and fine grille bars. Reduced budgets shorten both ranges, and eviction frees instance buffers and merged geometries.

Street materials respect previously authored corridors first. Local fallbacks use the existing road geometry and tags to distinguish service drives, residential lanes, concrete, pavers, steps and compacted surfaces. A short, nearby batch of road surfaces can appear before the district finishes, then yields to the completed mesh. Local sidewalks share the existing streaming budget. Paint follows the unmarked-road tag and keeps gaps at the mouths of connected, at-grade branches. Existing mapped crossings remain.

The asphalt, generated footways and surface clipping masks meet at shared outside corners on gentle bends of consecutive residential, living street and service segments. They use a separate corner for each width. This is a visual treatment of equal-width segments in the same mapped way. It leaves junctions between independent ways, sharp turns, grade changes and bridges in their previous geometry.

## Reproduction

Run from the repository root with the existing webapp dependencies.

```sh
node webapp/scripts/compile-tirana-residential-yards.mjs
node --test test/tiranaResidentialYard*.test.*js test/tiranaYardEntrance.test.mjs test/tiranaNeighbourhoodRoofs.test.cjs
node --test test/tiranaBoundaryFinishes.test.mjs test/tiranaOrdinaryBoundaryRendering.test.cjs test/tiranaMappedPerimeterWalls*.test.mjs
node --test test/tiranaStreetFinishes.test.mjs test/tiranaResidentialBends.test.mjs test/tiranaDistrictStartup.test.cjs test/tiranaStreetDetail*.test.mjs
npm run test:navigation --prefix webapp -- HousingEntrances TiranaStreetsLobbyNovember retiredGames Revolucion.navigation
```

The navigation fixture also recomputes the apartment entrance list from the shared world. For visual checks use the same camera, time of day, map version and streaming warm-up in both scenes. Geometry counts depend on the camera and the selected track.
