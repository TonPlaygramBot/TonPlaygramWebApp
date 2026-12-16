# Kalaja e Tiranës — Murat Toptani paving and entrance

## Street references

Tirana's [promenade guide](https://tirana.al/pika-interesi/pedonalja-murat-toptani) describes the pedestrian route past the castle towards Ura e Tabakëve. The [regional heritage authority](https://drtktirane.gov.al/monumentet/kalaja-e-tiranes-i-01) identifies the castle's Murat Toptani location. A [2026 Public Procurement Commission record](https://openprocurement.al/en/dokument/kpp/21591#page=2) uses the address opposite Kinema Milenium, Pedonalja. The old National Theatre parcel is separate. The [22 October 2026 ATSH report quoting the minister](https://ata.gov.al/2026/10/22/teatri-i-ri-kombetar-gonxhja-punimet-e-infrastruktures-mund-te-zgjasin-edhe-nje-vit/) describes ongoing construction and adaptation. This work leaves that site alone.

Panoramax returned no frames in six local searches across the pedestrian strip and the entrance. The exterior references below are ground-level photographs on Wikimedia Commons. The dates are capture dates. They support a historical appearance and do not establish today's exact paving, signs or business use. All meshes and shader work are original. No photographs, image crops or logos are distributed.

| View | Observations |
| --- | --- |
| [Aktron, 21 August 2014](https://commons.wikimedia.org/wiki/File:Tirana,_p%C4%9B%C5%A1%C3%AD_z%C3%B3na.jpg) | Light paving beside dark stone strips inlaid with narrow pale lines along the walk. |
| [Pasztilla, 8 June 2019](https://commons.wikimedia.org/wiki/File:Tirana_Castle,_Albania_2019_02.jpg) | Limestone courses, arch, curved shutter profile and low stone remnant east of the main entrance. |
| [Sharon Hahn Darlin, 31 December 2022, square](https://commons.wikimedia.org/wiki/File:Tiran%C3%AB,_Albania,_31_December_2022_-_Pedestrian_Square.jpg) and [bicycles](https://commons.wikimedia.org/wiki/File:Tiran%C3%AB,_Albania,_31_December_2022_-_Pedestrians_and_parked_bicycles.jpg) | Light square flags with stone inlays, bike parking, forecourt and ironwork. |
| [Sharon Hahn Darlin, 31 December 2022, side view](https://commons.wikimedia.org/wiki/File:Tiran%C3%AB,_Albania,_31_December_2022_-_Police_Van.jpg) | Raised metal “KALAJA E TIRANËS / FAMILJA TOPTANI” to the right of the arch. The relief and small slatted crest use approximate dimensions. |

## Footprints, limits and shared rendering

Source © OpenStreetMap contributors, ODbL 1.0. The Geofabrik Albania extract dated 12 December 2026 has SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The project uses the existing world coordinates and retains the original road and building data.

* Match the 16 segments on [way 458859558](https://www.openstreetmap.org/way/458859558), one [pedestrian spur](https://www.openstreetmap.org/way/742358126), 18 castle walk segments on [685126660](https://www.openstreetmap.org/way/685126660) and [735901346](https://www.openstreetmap.org/way/735901346), and 20 on the eastward [unnamed continuation](https://www.openstreetmap.org/way/232051787). Their tags establish pedestrian paving stones. Both games retain all 55 exact endpoint pairs, spanning approximately 682 m. Keep the four asphalt vehicle links of [way 469986175](https://www.openstreetmap.org/way/469986175) excluded.
* The existing shader and packed geometry attributes carry square stone joints and the contrasting longitudinal bands. Limit bands to the 16 mainline links. The inlays, tile size, colours and square finish inside the castle are visual estimates fitted to the game's existing three-metre path.
* Anchor the open arch at [gate 6419688765](https://www.openstreetmap.org/node/6419688765) and use the local tangent of [city wall 1013420900](https://www.openstreetmap.org/way/1013420900). The 30 m wall section, 6.1 m clear opening, 37.2 m low stone continuation and forecourt are visual approximations. Stop before the [round remnant](https://www.openstreetmap.org/way/1013420899) where a retained vehicle road overlaps the original circle. A short group of green loops represents [bike parking 10977923732](https://www.openstreetmap.org/node/10977923732). Its full mapped capacity of 25 was not modelled.
* The gateway uses one lazy vertex-coloured mesh. The perimeter wall checks reject obstruction of the solid sections and the race track. Existing path surfaces draw above the shallow forecourt. The model is visual only and leaves player collisions, lane widths and route planning untouched.

The street name plate on the approach obscured the right-hand line of lettering in the first WebGL review. The offline sign planner now reserves its view from the north walk. Regenerating the data moves one post along the same street, preserving all 1,524 eligible names and the complete set of 4,455 posts.
