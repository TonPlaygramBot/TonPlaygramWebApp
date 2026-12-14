# Vëllezërit Frashëri boulevard corner

## Source and scope

- [Laguna's official branch page](https://laguna.al/laguna-1-bulevardi/) identifies the original Dëshmorët e Kombit kiosk. The existing OSM kiosk outline is way/1111613943, and the turn of the frontage uses the known intersection with Bajram Curri and Artur's orientation correction. No surveyed doorway or changes to the host shell, building height, collision or storefront POI are claimed.
- [Bar West](tirana-bar-west.md) retains map node/12779107687 and has a separate park-facing pavilion near the north tower. AMO SUSHI uses the tower bay. The local [first-person park account](https://www.spottedbylocals.com/tirana/lulishtja-vellezerit-frasheri/) places both businesses and children's activity next to the park. The window/door and lower exterior are original frontage details.
- Park outline: [OpenStreetMap way/465410507](https://www.openstreetmap.org/way/465410507) from the retained project extract, © OpenStreetMap contributors, ODbL. An [on-site report from October 2020](https://www.respublica.al/2020/10/13/fotorrethohet-lulishtja-te-v%C3%ABllez%C3%ABrit-frash%C3%ABri-sh%C3%ABnimi-kujdes-zon%C3%AB-e-rrezikshme) identifies a small basketball court by the park; the article does not establish the current exact outline, equipment or operation. Props use an original compact court and family play pad. Site, dimensions, colors and equipment are visual approximations within the mapped parcel, not a verified present-day survey.
- No third-party photography, logos, or geometry were copied. The same StreetLife atlas and ParkAttractions layers serve the two games, with existing Racing ribbon clearance, existing trees and existing roads/footways preserved. These are scenery, not new interactive sports or shopping features.

## Verification

`node --test test/tiranaFrasheriBoulevard.test.mjs test/tiranaPyramidBoulevard.test.mjs` covers the real intersection/footprint, west terrace identity, park containment, and racing/future map conflict rejection. A headless Three scene-object smoke test found 10 local mesh batches and 1,236 triangles for both features combined; meshes are lazily created and hidden in the distance. No claim of GPU performance or phone gameplay verification.
