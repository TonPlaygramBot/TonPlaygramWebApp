# Parku Rinia and Taivani

The shared outdoor layer dresses the two small formal gardens beside Taivani, the lawns along the paths, the fountain walk and the public park edges. This pass leaves the existing Taivani architecture, the three fountain jets, pedestrian network, buildings and collision shapes intact.

## Evidence and placement

The [park record](https://aprtirana.al/parqe-rekreative/parku-rinia/) and the [existing Taivani reference notes](tirana-taivani-fountain.md) provide context. The current city archive and the local Albania extract dated 2026-12-12 21:21 UTC supply all geographic positions. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

- The flower groupings follow Parku Rinia way 248355618, its two entrance gardens 1111644199 and 1111644200, and eleven grass polygons. The 449 short planted sections form one set of scene details. The count describes rendered modules, not a census of real flower beds. Placement and colours are original estimates. The layout was checked against building footprints, trunks, fixtures, paths, play areas, the service canopy on the eastern verge and water boundaries.
- The existing lawn grid produced four estimated trunks inside Taivani's mapped pond 233519336. A filter restricted to inferred Parku Rinia canopy clears them while preserving all mapped tree nodes.
- Jointed paving follows the fountain outline. Two smaller water polygons 1089190509 and 1089190511 receive a low inward stone lip. Breaks in this lip clear widened game footways. Paving under the ten recorded public seats follows their existing nodes. The shared bench registry still owns all ten seats.
- Plant colours, dimensions, grouping, masonry and paving details are interpretations. This pass includes no new street photography, copied imagery, purchased assets or survey of flower species.

## Runtime and validation

The layer builds on first approach, uses one paving batch and three instanced vegetation batches, and updates nearby detail after five metres of movement or a quality change. Standard mode caps the visible borders at 260, with leaf and petal detail for the nearest 110 within 62 m. Battery mode allows 118 borders and 36 detailed clusters within 32 m. Racing suppression applies to each bed and seating apron, and to whole pond borders. These are rendering budgets. Device frame rate was not measured.

Map checks run with `node --test --test-isolation=none test/tiranaRiniaGardens.test.mjs`. Run `npm run test:navigation --prefix webapp -- RiniaGardens --maxWorkers=1 --minWorkers=1` for Three.js staging, culling, exclusion and cleanup.

For a visual review, look from (−77, 2.55, 395) toward (−73, 1.03, 369) for Taivani or from (−59, 2.3, 306.35) toward (−75, 1, 307) for the small formal gardens. Heights are relative to local terrain.
