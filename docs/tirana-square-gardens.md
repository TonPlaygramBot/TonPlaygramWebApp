# Sheshi Skënderbej and Opera gardens

The shared outdoor layer follows the six planted lawns south of the Skanderbeg monument in Parku Europa, and six lawns east of Pallati i Kulturës. The sculpture, its base, the open paving and the fountain have separate owners. The garden layer adds no collision surfaces or changes to road geometry.

## Evidence and placement

The local Albania OSM extract is dated 2026-12-12 21:21 UTC. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The node IDs and the lawn way IDs appear in `tirana-landmarks/squareGarden.mjs`. Positions use the game's projection about 41.3275° N, 19.8188° E. Coordinates were checked against the archived `SKENDERBEJ_GREEN_RINGS`, `CITY_COMPLETION.greenAreas`, the city roads, buildings, mapped furniture and existing tree positions.

* Parku Europa gets 38 backless stone seats and nine additional mapped trees. The stone tag and grey colour inform the pale, veined marble finish. Stone type, proportions, leaf species, canopy sizes and details such as planting and trim are artistic estimates.
* The Opera park gets 36 timber seats with stone supports. Eighteen are tagged wood. The other 18 have no recorded material, so they follow the local timber style. All 27 tagged backrests are retained. The seats by the fountain follow its outer arc. Existing trees provide the taller canopy here.
* Each seat follows its closest planted edge. Placement may shift by up to approximately 1.4 metres across that edge to clear the game paths. The generic bench pass skips only these nodes and six earlier positions within the replacement seats' footprint allowance.
* The repeated edging and planting runs step along mapped outlines, skipping paths and obstacles. Their start, step, side and count are stored together so the renderer need not query city polygons per frame. The geometry is original. No additional external textures or model downloads are needed.

The layer builds three instanced batches near Europa and four near the Opera. It hides each site at distance, reduces the viewing radius in battery mode and excludes the active racing ribbon. The existing mature-tree layer owns the extra tree LODs.

## Clock Tower and national flags

[The 2023 view across the square by BBB2021](https://commons.wikimedia.org/wiki/File:Book_Building_1.jpg) shows the southern flag beside the monument and the silhouette of Kulla e Sahatit behind the mosque. [Marina Lamaj’s 2024 close view](https://commons.wikimedia.org/wiki/File:Tirana_Clock_Tower_in_Skanderbeg_Square,_Albania.jpg) shows the stone shaft, light balustrade, thin dark rail, arched doors, radial dial surround, open belfry and steep dark roof. Both photographs are available under CC BY-SA 4.0. [Albinfo’s 2025 night view](https://commons.wikimedia.org/wiki/File:Tirana_2025_Skanderbeg-Square_at_night.jpg) (CC BY 4.0) shows the northern flag by the Palace of Culture. The pictures were consulted as references only. The new geometry and masonry pattern were authored locally.

The tower retains its shared world anchor. The lower shaft now fits the existing 5.6 m square collider, and the finial ends at its 35 m height. Both detail levels keep the belfry open between the paired round columns. The near model adds the balusters, fanlight surround, clock marks, four cardinal numerals and radial joints. The tower uses five material batches, 5,688 triangles nearby and 1,416 at distance. A single 256 × 256 generated texture supplies the masonry courses. The front and side details are repeated around the tower. The profile, colours, courses and fixed hand positions are visual approximations.

The two Albanian flags use the mapped coordinates and recorded heights of [the northern 30 m pole](https://www.openstreetmap.org/node/10039390126) and [the southern 17 m pole](https://www.openstreetmap.org/node/13137818893) from the same OSM extract. Their anchors are rounded to the nearest centimetre in the game projection. The proportions match the bundled Albanian flag artwork. Cloth size, folds, wind direction and fittings are visual estimates. Both flags share one static folded mesh and one texture. The nearer approach loads these assets once, with independent exclusions for racing. A texture that finishes decoding after retirement is discarded.

## Verification

Run `node --test test/tiranaSquareGardens.test.mjs test/tiranaNativeLandmarks.test.mjs test/tiranaRacingLandmarkVisibility.test.mjs` for map clearances and `npm run test:navigation --prefix webapp -- SquareGarden ClockTower SkenderbejSquare OperaPalace --maxWorkers=1 --minWorkers=1` for instancing, visibility, racing exclusion and disposal. The fixtures are static scenery. The tests do not measure device frame rate or establish survey precision.
