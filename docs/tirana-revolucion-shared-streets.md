# Shared street surfaces in Tirana 27 and Racing

Both games use the existing city geometry, pavement materials and [map attribution](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). The same surface detail runs on the asphalt ribbon in urban races. It leaves the handling model, street connectivity, terrain, lane markings and building footprints unchanged.

## Reading the road

The road pass uses a segment's tagged surface and lane count together with its width. A small subset of the central snapshot lacks surface tags. Those strips qualify only when named and consistent with the existing authored widths. The current selector accepts 38,375 source segments, including 36,074 explicitly mapped as asphalt and 2,301 from the compact central map. A source segment can be part of a longer street. This count describes eligible data before clipping, streaming and camera culling.

The shader varies roughness and colour in two paths per lane, fades small road repairs with distance and keeps patch coordinates stable across streamed cells. The existing city material byte carries the lane pattern. The closed course stores a pair of bytes on each existing ribbon vertex. Rain still controls the final film. Neither path adds a road mesh, a texture download or a draw pass.

## Architecture and references

For the [older apartment blocks](tirana-aged-housing-and-entrances.md), the existing housing layer supplies the windows, grille positions and balcony locations. Day and evening glazing, metalwork, stucco variation and the placement of repairs are procedural interpretations. Individual balconies and patches have not been surveyed.

The [West Balkans gallery](https://eurotrucksimulator2.com/buy.php) from SCS Software provided visual references for how worn road surfaces, balconies and shopfronts read from street level, especially images 004 and 012. The project uses its own materials and geometry. Google Street View requested browser verification before showing a panorama. No Street View imagery or simulator assets were imported.

## Boulevard lights and neighbourhood details

The art pass interprets the dates as 2026. Top Channel documented the gathering on [13 October](https://top-channel.tv/2026/10/13/studentet-therrasin-proteste-kombetare-nis-tubimi-perpara-ministrise-se-arsimit/) and described [16 October](https://top-channel.tv/2026/10/16/kater-dite-protesta-dhe-perplasje-mediat-prestigjioze-nderkombetare-i-kushtojne-vemendje-situates-se-tensionuar-ne-tirane/) as the fourth day. See also the [15 October archive](https://www.balkanweb.com/2026/10/15/). The later visual references include [28 November](https://top-channel.tv/2026/11/28/nga-reuters-te-associated-press-protesta-e-dhunshme-e-28-nentorit-jehone-ne-mediat-nderkombetare-tubim-i-udhehequr-nga-studentet-kunder-qeverise/), [29 November](https://top-channel.tv/2026/11/29/fotolajm-protesta-ne-diten-e-clirimit-tirana-mes-molotoveve-gazit-lotsjelles-dhe-ujit-me-presion/) and [8 December](https://top-channel.tv/2026/12/08/live-ore-perplasjesh-ne-protesten-ne-diten-e-rinise-bulevardi-kthehet-ne-arene-perleshjesh-fishekzjarre-e-molotov-drejt-policise-disa-te-shoqeruar-ne-komisariat/). Only the streetscape, colours and lighting informed this pass. No press photography is packaged with the games.

Both city renderers place 23 decorative spans over Bulevardi Dëshmorët e Kombit. The hanging white globes brighten after dark. The flags use the bundled Albanian flag texture on curved cloth. The spacing, scale and number of decorations are artistic approximations and the decoration is available year-round in game. Three instanced batches load near the boulevard. The lights add no physical obstacles or dynamic light sources.

The wider city pass adds [balcony textiles](tirana-older-balcony-textiles.md) and [sidewalk finishes](tirana-sidewalk-finishes.md). Those pages describe the coverage, exclusions and limits of the source data.

## Checks

Run `node --test test/tiranaAsphaltWear.test.mjs test/tiranaDistrictStartup.test.cjs test/tiranaRuralRoadBudget.test.cjs test/tiranaAgedHousing.test.mjs` from the repository root. The browser suite covers apartment geometry with `npm run test:navigation --prefix webapp -- HousingBalconies HousingEntrances HousingShopfronts`. Verify the apartment windows in both light settings and inspect the surface on a dry and a wet urban circuit.
