# St Paul’s Cathedral and the Namazgja Mosque

The shared city layer keeps the existing map footprints in Tirana 27 and Racing. Geography is from © OpenStreetMap contributors, ODbL 1.0. The original 3D details interpret visible architectural features. No photography, new textures or external services are required in play.

## Bulevardi Zhan d’Ark

[St Paul’s Cathedral](https://www.openstreetmap.org/relation/6786176) and the adjoining parish building share the same polygon. The former roof crossed the parish building and put the cross at the bounding-box midpoint. The new sloped tower rises over the eastern nave. The courtyard remains open. The central stained-glass window follows two adjacent facets of the mapped front.

- [Archdiocese façade](https://kishatirane.com/fasada/), photographs CATT3 and CATT6, October 2026 upload paths, capture dates unknown. The photos show a pale central curve over the entrance, coloured glass tapering to a point above the narrow shaft, and vertical strips flanking it. The game uses abstract pieces of coloured glass. The figurative artwork, rooftop sculpture and temporary decorations are omitted.
- [Martin Brož, view from the Lana](https://commons.wikimedia.org/wiki/File:Moderni_katolicka_katedrala_v_Tirane%2C_v_popredi_ricka_Lan.jpg), CC BY 3.0, capture date unknown. The existing local reference shows the angled silhouette and the cross above the church. The tower placement, roof behind it and the side and rear window spacing remain approximations.
- [Panoramax, 28 February 2026](https://panoramax.xyz/#pic=ff5130d7-7d01-48b7-bd10-76ba071de35e) and [15 February 2026](https://panoramax.xyz/#pic=b2019ccf-e5a4-4848-8b36-629dc2e8ac8c), IrdiIs, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), show the approach and bronze-coloured fence. The forward-facing frames miss most of the entrance. The existing [cathedral railings](tirana-cathedral-railings.md) remain separate.

## Rruga e Elbasanit

[Namazgja](https://www.openstreetmap.org/way/461375120) retains the authored Blender models, footprint transform, dome and minaret heights. One local vertex-colour batch adds shallow paired arches, stone screens above the prayer hall, supports beneath the smaller domes, window sills, door relief and the missing landing between the top stair and the door. The viewer distance limits are 280 m in normal mode and 135 m on the battery setting.

- [Sharon Hahn Darlin, exterior from the steps](https://commons.wikimedia.org/wiki/File:Tiran%C3%AB%2C_Albania%2C_2_January_2023_-_Namazgjah_Mosque.jpg), CC BY 2.0. The game catalogue records 31 December 2022. The filename refers to 2 January 2023. This pre-opening view shows the pale paired arches, perforated windows and projecting bands. Screen counts, repetitions on other elevations and trim colours are artistic estimates fitted to the existing model. The game keeps the existing shorter stair rather than extending it beyond its current bounds.
- [Panoramax, 15 February 2026](https://panoramax.xyz/#pic=f40222f4-3ef3-46c1-a877-8d7749c6fb24) and [28 February 2026](https://panoramax.xyz/#pic=844d3ff9-8cc7-4f9e-a0a5-90a7e9ea0051), IrdiIs, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), show the roads, vegetation and parts of the perimeter. They do not establish the current upper elevations.

Run `npm run test:navigation --prefix webapp -- WorshipExteriors` for the entrance and courtyard ray tests, triangle limits, distance visibility and disposal checks.
