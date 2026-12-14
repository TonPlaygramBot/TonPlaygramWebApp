# 9 Katëshet and Ushtari i Panjohur

## Source and scope

The [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html) extract is dated 12 December 2026.
Its SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0.
The map date does not establish that each business is still open.

The old rendering had a gap between the residential towers. Three shops
had been projected onto the towers or a wall facing away from the road.
[Restoring both gallery polygons](tirana-central-relations.md) allows a more
specific assignment. Each tenant below has a mapped point. Dimensions, exact door
positions and interiors are estimates. The model uses 3.2 m for one storey.
Where photographic cues exist, they apply only to the indicated branch.

| OSM node | Tenant | Host way or relation | Evidence and remaining uncertainty |
| --- | --- | --- | --- |
| 5922575598 | Armir Farma | 682795153 | Shares the north wall with Ópa |
| 10101347122 | Harli | relation 9472591 | Red lettering on warm fascia, dark red cloth, west side |
| 5418315322 | Pastrim kimik | relation 9472591 | Interior point, unconfirmed opening on the inner court |
| 10101347145 | Dua | relation 9472591 | Street-side lettering, former table fell inside restored shell |
| 10101347143 | Oriole | relation 9472591 | Name from the map, partial lettering in earlier image |
| 10738839805 | Manna | relation 9472591 | name:en and light lettering on red |
| 4568853152 | Intesa Sanpaolo | relation 9472592 | White and green on the west side. The mapped point is deep inside the building, about 19.2 m from the rendered fascia. The exact bay remains uncertain. |
| 7214507485 | Europa Caffe | 470177345 | Faces the pavement beside the shared wall |
| 4405609589 | Tirana Bank | 404972881 | Frontage along Luigj Gurakuqi |
| 12090355265 | Alliverishi | 695679633 | Short external return |
| 11182219611 | Rozafa Tuna | 695679633 | Lettering only above the service lane |

## Street imagery

The following images informed the geometry, lettering or palette. No photographic
pixels were imported. Google Street View was unavailable behind a verification screen.
The February 2026 sequence is by IrdiIs on [Panoramax](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56), CC BY-SA 4.0.

* [Harli](https://panoramax.xyz/#pic=12f95a26-2558-40a2-87dc-4cecab6ec5c4),
  [Manna](https://panoramax.xyz/#pic=1e266432-8311-4c85-9d64-ae8c8a87d3f3),
  [Manna and Dua](https://panoramax.xyz/#pic=4d78a88c-030d-4451-9da7-01d86c7ed954),
  [Intesa](https://panoramax.xyz/#pic=e2b61253-3b40-4261-a090-08c66f33f79b) and
  [Big ekspres](https://panoramax.xyz/#pic=e89ae4ce-19e7-4cf2-bb8f-8972dac3e1d0).
* [Sophie](https://panoramax.xyz/#pic=73980b77-99b2-4f49-be01-963a5c0849e4),
  [PizzArte](https://panoramax.xyz/#pic=b2dacee3-12ac-489b-93a7-e67310ada5f6),
  [Neptun](https://panoramax.xyz/#pic=9d71fc5b-5a9a-4319-bc2f-f4613c2ee9d6) and
  [Qemal Stafa](https://panoramax.xyz/#pic=38a69f68-5961-45b6-8c00-c477e61f3d3d).
  A [January 2020 photograph of Neptun](https://commons.wikimedia.org/wiki/File:Campaign_for_boycotting_Samir_Mane,_owner_of_Balfin_Group._08.jpg) by Red duck on vacations (CC0) also shows the blue band.
* KartaView sequence 3558801, 5 June 2020. [Dua and pavement](https://api.kartaview.org/2.0/photo/1289948405/),
  [Oriole area](https://api.kartaview.org/2.0/photo/1289948549/),
  [Intesa](https://api.kartaview.org/2.0/photo/1289948073/),
  [Mon Cheri](https://api.kartaview.org/2.0/photo/1289948969/) and
  [second view](https://api.kartaview.org/2.0/photo/1289948913/). The circular red plaque, charcoal panels and burgundy fabric at Mon Cheri reflect the earlier views.

## Shared shop and pavement checks

The offline review scanned 3,530 register entries and matched 3,513 to OSM objects.
It made 344 guarded decisions. Each requires the old tenant, host, width, position
and orientation. The raw registers remain intact. Cases include 266 street corrections
and 19 name changes. These sets overlap. An unsupported address at Dorgen was cleared.
For the three changed names with door schedules the existing hours still matched the extract.

The script tests the visible band from 5 cm to 21 cm or 33 cm in front of the bay
against ground-level polygons. Three sections were narrowed, two relocated to the only
clear wall facing the recorded road and 37 withheld for obstruction. Four more were trimmed
at shared corners. Another 16 POIs mapped to other floors and three uncertain tenant changes
no longer get a ground-floor display. This check covers the storefront band. It cannot
establish the current lease or certify every shop accessory. See [terrace clearance](tirana-terraces.md)
and the [separate sidewalk audit](tirana-paving-partition.md).

The two blocks of pavement use vertices from existing building edges. The compiler
subtracts the road envelope, earlier shop thresholds, buildings, greenery and tree openings before triangulation.
Stone dimensions, colour, opening sizes and slopes remain estimates. The shared tree
loader measures the bottom 2.5 percent of each rigid prototype once. Its root now
stays over the planting point when the crown rotates. Rotating about the previous
bounding-box centre shifted the base of a six-metre-wide urban tree by roughly 1.3 m.
No tree coordinates or source meshes changed.

## Reproduce

Use a local PBF at the recorded revision, Python with osmium, and the repository dependencies.
Review the generated files before replacing either checked-in dataset.

```sh
node webapp/scripts/tirana/reviewRetail.mjs --ids > /tmp/tirana-retail-ids.json
python3 webapp/scripts/tirana/extract_retail_review.py /tmp/tirana-retail-ids.json albania.osm.pbf > /tmp/tirana-retail.json
node webapp/scripts/tirana/reviewRetail.mjs /tmp/tirana-retail.json > /tmp/retailReviewData.mjs
node webapp/scripts/tirana/compileBarrikada.mjs > /tmp/barrikadaData.mjs
cmp /tmp/retailReviewData.mjs webapp/src/games/tirana-street-life/retailReviewData.mjs
cmp /tmp/barrikadaData.mjs webapp/src/games/tirana-street-life/barrikadaData.mjs
node --test test/tiranaRetailReview.test.mjs
npm run test:navigation --prefix webapp -- NineShopFinish ShopPavingLayer ShopAwnings SourceFoliage --maxWorkers=1 --minWorkers=1
```
