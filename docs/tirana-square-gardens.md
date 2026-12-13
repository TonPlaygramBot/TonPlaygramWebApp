# Sheshi Skënderbej and Opera gardens

The shared outdoor layer follows the six planted lawns south of the Skanderbeg monument in Parku Europa, and six lawns east of Pallati i Kulturës. The sculpture, its base, the open paving and the fountain have separate owners. The garden layer adds no collision surfaces or changes to road geometry.

## Evidence and placement

The local Albania OSM extract is dated 2026-12-12 21:21 UTC. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The node IDs and the lawn way IDs appear in `tirana-landmarks/squareGarden.mjs`. Positions use the game's projection about 41.3275° N, 19.8188° E. Coordinates were checked against the archived `SKENDERBEJ_GREEN_RINGS`, `CITY_COMPLETION.greenAreas`, the city roads, buildings, mapped furniture and existing tree positions.

* Parku Europa gets 38 backless stone seats and nine additional mapped trees. The stone tag and grey colour inform the pale, veined marble finish. Stone type, proportions, leaf species, canopy sizes and details such as planting and trim are artistic estimates.
* The Opera park gets 36 timber seats with stone supports. Eighteen are tagged wood. The other 18 have no recorded material, so they follow the local timber style. All 27 tagged backrests are retained. The seats by the fountain follow its outer arc. Existing trees provide the taller canopy here.
* Each seat follows its closest planted edge. Placement may shift by up to approximately 1.4 metres across that edge to clear the game paths. The generic bench pass skips only these nodes and six earlier positions within the replacement seats' footprint allowance.
* The repeated edging and planting runs step along mapped outlines, skipping paths and obstacles. Their start, step, side and count are stored together so the renderer need not query city polygons per frame. The geometry is original. No additional external textures or model downloads are needed.

The layer builds three instanced batches near Europa and four near the Opera. It hides each site at distance, reduces the viewing radius in battery mode and excludes the active racing ribbon. The existing mature-tree layer owns the extra tree LODs.

## Verification

Run `node --test test/tiranaSquareGardens.test.mjs` for map clearances and `npm run test:navigation --prefix webapp -- SquareGarden --maxWorkers=1 --minWorkers=1` for instancing, visibility, racing exclusion and disposal. The fixtures are static scenery. The tests do not measure device frame rate or establish survey precision.
