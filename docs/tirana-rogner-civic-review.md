# Rogner Hotel, Kryeministria and Kuvendi

Tirana 27 and Racing render these exteriors through the same `ReferenceFacades` code. These are original game models. Dimensions, colours, sign spacing and the stylised eagle silhouettes are estimates. No new photographic image, logo file or downloaded model is bundled. The review used public exterior references and the existing map projection.

## Rogner Hotel Tirana

The five-storey hotel [way 249185545](https://www.openstreetmap.org/way/249185545/history/14) has a small projecting bay on its north-west curve. Two early colour photographs, [the 2007 elevated view](https://commons.wikimedia.org/wiki/File:Rogner_hotel,_Tirana,_Albania,_20070713_img_1226.jpg) and [the street view](https://commons.wikimedia.org/wiki/File:Tirana_Rogner.JPG), show red ROGNER letters to the left of this bay and HOTEL to the right. [Andrew Milligan sumo’s 2019 photograph](https://commons.wikimedia.org/wiki/File:Rogner_Hotel,_Tirana_(49600188791).jpg) shows the double-headed eagle above the bay, the right-hand word, paired windows and crossed rails. The model combines these dated observations. The photographs reviewed do not establish a third-party rooftop advertiser or confirm today’s sign colour.

The [hotel gallery](https://www.hotel-europapark.com/en/overview/gallery/hotel.html) also shows a [separate smaller sign above the lobby canopy](https://www.hotel-europapark.com/typo3temp/_processed_/csm_Tirana_DSC3675_0eb0ab28b4.jpg). [KartaView 1289942041](https://api.kartaview.org/2.0/photo/1289942041/) and [1289942137](https://api.kartaview.org/2.0/photo/1289942137/) from 5 June 2020 inform the light wall colour, railings and street-level appearance.

In the 12 December 2026 Geofabrik Albania extract, [way 692292410 v3](https://www.openstreetmap.org/way/692292410/history/3) has `building=roof`, `layer=1` and shares the [main door node](https://www.openstreetmap.org/node/6498475597) with the hotel. A separately rendered 4.15 m canopy replaces the view-blocking 15 m generic block at this location. The original source and gameplay collision data stay intact. The operator’s campus polygon [way 470258643](https://www.openstreetmap.org/way/470258643) matched five structures. Its automatic panels are suppressed in both business sign renderers to avoid extra boards on the hotel and unverified signs on ancillary buildings.

## Kryeministria

The [2014 photograph](tirana-public-buildings.md) documents the relief and balcony on [way 384505310](https://www.openstreetmap.org/way/384505310). [KartaView 1289942573](https://api.kartaview.org/2.0/photo/1289942573/) and [1289942689](https://api.kartaview.org/2.0/photo/1289942689/) from 5 June 2020 show the later projecting metal canopy and its ribbed underside. [Panoramax, IrdiIs, 27 February 2026, CC BY-SA 4.0](https://panoramax.xyz/#pic=958e96cc-ca8a-461f-8eaf-be02c4f5ad42) confirms the diagonal supports, shaded tall windows and varied limestone tones. Existing courtyards and the boulevard alignment are retained.

## Kuvendi

The [2017 photograph by Kj1595](https://commons.wikimedia.org/wiki/File:Kuvendi_i_Shqip%C3%ABris%C3%AB.jpg) shows a vertical red shield over the timber entrance and raised lettering on the frieze of the [plenary hall](https://www.openstreetmap.org/way/256162012). The model uses the project’s existing typeface, a gold rim and an original dark eagle in one static mesh. No newer matching street view was obtained for this elevation.

## Verification

Run `npm run test:navigation --prefix webapp -- BoulevardFronts --maxWorkers=1` for the roof and lobby sign extents, canopy sightline, mapped footprint preservation, civic detailing, and disposal. The sightline test covers the rendered geometry only. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

In the full city, two west-facing camera checks toward this entrance were
obstructed by neighbouring geometry. In particular, [way 459085889](https://www.openstreetmap.org/way/459085889)
has a mapped footprint and no surveyed height in the local extract. The
existing scene assigns 24 m there. Keep this unresolved until the neighbouring
height and the actual orientation of the entrance are corroborated. The close
view of the Kuvendi model in the review album isolates the facade layer.
