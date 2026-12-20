# Revolucion park terraces

Free Protest uses the existing city surface, Taivani building, mapped basin and three jets, garden beds and mapped café address. The terrace meshes use the same city coordinates during gathering and travel. The added street furniture and planting are original geometry. No new reference photos or textures ship with the game.

## Lulishte “1 Maj”

The restaurant is [OpenStreetMap node 3841889257](https://www.openstreetmap.org/node/3841889257), version 3 dated 12 June 2024, in [building 660616280](https://www.openstreetmap.org/way/660616280) on Rruga e Elbasanit opposite the Great Mosque. The existing commercial frontage is at (547.411, 157.96). This identifies the restaurant independently of the similarly named bus stops. The neighbouring building to the south has its own business.

The hedge follows [wall 1280985014](https://www.openstreetmap.org/way/1280985014). Two openings accommodate the mapped customer path across ways [1192487159](https://www.openstreetmap.org/way/1192487159), [1206747842](https://www.openstreetmap.org/way/1206747842), [1206747841](https://www.openstreetmap.org/way/1206747841), [1206747840](https://www.openstreetmap.org/way/1206747840) and [1206747839](https://www.openstreetmap.org/way/1206747839). These records are in the repository's tirana-urban archive. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

Street photographs by IrdiIs, 15 February 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), viewed on Panoramax.

- [Northeast approach](https://panoramax.xyz/#pic=462a3a9b-1bb7-4b92-a415-d180fc99b0ea) shows dense clipped leaves over a low base, round lamps, mature pale trunks and the mosque beyond the buildings.
- [Customer gate](https://panoramax.xyz/#pic=89d435a9-a4ff-4108-b9ee-556324a96430) shows square white piers and overhanging caps.

The photographs establish the street edge. Garden trees, café tables and sunshades behind it, foliage in leaf, wall heights and the widened pedestrian openings are artistic estimates. The business remains on the same commercial wall. Revolucion uses a reduced city scene where the base building appeared blank. Its glazed garden entrance, green striped awning and lettering are an artistic interpretation of the mapped café. For inspection, look from (574, 3.2, 166) towards (561, 1.05, 151), or from the path at (556.5, 3.1, 161) towards (547, 1.05, 157.7).

## Parku Rinia and Taivani

[Building 236569963](https://www.openstreetmap.org/way/236569963) and [pond 233519336](https://www.openstreetmap.org/way/233519336) retain the geometry described in the [gardens notes](tirana-rinia-gardens.md) and [fountain notes](tirana-taivani-fountain.md).

- [Avi1111 / Dr. Avishai Teicher, 12 July 2014](https://commons.wikimedia.org/wiki/File:Taiwan_center_in_Tirana.JPG) shows pale parasols, low hedges, turquoise and amber seating and cross-braced railings at the pond.
- [Afiller329, 26 September 2026](https://commons.wikimedia.org/wiki/File:Taiwan_park_at_Tirana.jpg) shows the curved red trim and glass cupola at night.

The in-game seat layout and dimensions are estimates. The trim follows the existing concrete ribbon and the low rail follows the southern pond outline. A view across the fountain starts at (−78, 3.6, 393) facing (−85, 3.7, 336).

## Kuvendi facing Rruga George W. Bush

The retained [Parliament footprint, way 256162012 v11](https://www.openstreetmap.org/way/256162012/history/11), dated 15 January 2025, has one tagged doorway on its projecting east-northeast wall. [Node 12352092446 v1](https://www.openstreetmap.org/node/12352092446/history/1), dated 18 November 2024, records `entrance=yes` at 41.3260402, 19.823309. The nearby end of [driveway 657646042 v6](https://www.openstreetmap.org/way/657646042/history/6), also dated 18 November 2024, faces that point. These features are in `assets-source/tirana-neighbourhood/source.osm.json.gz`. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

The existing entrance model now centres on that vertex at (376.93, 162.50). Its horizontal scale fits between the nearer wall corner and the corresponding distance on the opposite side of the doorway. The wall segments remain separate in the source polygon. The existing pale pilasters, timber door, shield and inscription follow [Kj1595’s photograph from 26 December 2017](https://commons.wikimedia.org/wiki/File:Kuvendi_i_Shqip%C3%ABris%C3%AB.jpg), CC BY-SA 4.0. The [Shqiptarja article published 19 December 2026](https://shqiptarja.com/video/pas-kryeministrise-protestuesit-ndalese-edhe-para-kuvendit-policia-kordon-djegin-koshat-e-plehrave-ne-mes-te-rruges) provides a visual cross-check. Its publication date does not establish the date of the image. The map determines placement, while the model dimensions remain estimates.

## Checks

Run `npm run test:navigation --prefix webapp -- BoulevardFronts --maxWorkers=1 --minWorkers=1` to check the Parliament doorway, driveway alignment, single inscription, clear entrance wall and retained source geometry.

Run `node --test --test-isolation=none test/tirana27-revolucion-park-frontages.test.mjs`. The tests check mapped site identifiers, finite geometry, per-site vertex and triangle budgets, disposal and raised vertex clearance along the three-metre mapped walks. The two gardens each add a single cullable mesh. A single procedurally painted 512 × 512 atlas supplies both foliage cutouts and the café entrance. Its texture is released with the scene. No mobile frame-rate measurement is implied.
