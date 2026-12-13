# Shared street surfaces in Tirana 27 and Racing

Both games use the existing city geometry, pavement materials and [map attribution](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). The same surface detail runs on the asphalt ribbon in urban races. It leaves the handling model, street connectivity, terrain, lane markings and building footprints unchanged.

## Reading the road

The road pass uses a segment's tagged surface and lane count together with its width. A small subset of the central snapshot lacks surface tags. Those strips qualify only when named and consistent with the existing authored widths. The current selector accepts 38,375 source segments, including 36,074 explicitly mapped as asphalt and 2,301 from the compact central map. A source segment can be part of a longer street. This count describes eligible data before clipping, streaming and camera culling.

The shader varies roughness and colour in two paths per lane, fades small road repairs with distance and keeps patch coordinates stable across streamed cells. The existing city material byte carries the lane pattern. The closed course stores a pair of bytes on each existing ribbon vertex. Rain still controls the final film. Neither path adds a road mesh, a texture download or a draw pass.

## Architecture and references

For the [older apartment blocks](tirana-aged-housing-and-entrances.md), the existing housing layer supplies the windows, grille positions and balcony locations. Day and evening glazing, metalwork, stucco variation and the placement of repairs are procedural interpretations. Individual balconies and patches have not been surveyed.

The [West Balkans gallery](https://eurotrucksimulator2.com/buy.php) from SCS Software provided visual references for how worn road surfaces, balconies and shopfronts read from street level, especially images 004 and 012. The project uses its own materials and geometry. Google Street View requested browser verification before showing a panorama. No Street View imagery or simulator assets were imported.

## Checks

Run `node --test test/tiranaAsphaltWear.test.mjs test/tiranaDistrictStartup.test.cjs test/tiranaRuralRoadBudget.test.cjs test/tiranaAgedHousing.test.mjs` from the repository root. The browser suite covers apartment geometry with `npm run test:navigation --prefix webapp -- HousingBalconies HousingEntrances HousingShopfronts`. Verify the apartment windows in both light settings and inspect the surface on a dry and a wet urban circuit.
