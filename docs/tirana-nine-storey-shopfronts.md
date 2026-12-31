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

## Door and tenant review after the first pass

The second pass in `reviewRetail.mjs` uses the same 12 December 2026 extract and
checks the combined result of the first pass. It keeps the source registers
unchanged. Of 17 records absent from that extract, 14 carried a business
name. The clients withhold these 14 outdated shopfronts, including the former
Vodafone and Luara labels on Luigj Gurakuqi. This is insufficient evidence to
declare a closure or identify a replacement. Three anonymous inserts are
unchanged. The two Nalu restaurant points map to the same building less than
four metres apart. The model uses the one with the smaller displacement to
the façade, node 13106545966. Distinct trades sharing an operator, such as
the Xhangolli supermarket and bakery, retain their separate openings.

For ordinary unreserved doors the compiler checks a 0.96 m strip from 30 cm to
1.55 m in front of the opening against solid walls, including inner rings. It
checks each display band separately against the ground carriageway mask.
It tries the widest usable span first, allowing at most 1.2 m of translation
along the original edge. When a passage remains blocked, only a single clear
wall on the same host facing the mapped address can replace the old wall.
The original 36 repaired road overlaps and four repaired approaches are tested
on both cities. The two changed wall directions are Market Klejdi on Korabi
and Barber Shop Paris on Hoxha Tahsin. The other two doors, Kolonat and Fast
Food Gerti, stay on their original walls. Eight other obstructed approach
envelopes and 70 road conflicts in the eligible set initially had no safe fit
under these rules. The checks do not prove street accessibility or establish
the actual door locations. Bespoke entrances, terraces and kiosks use separate
placement rules.

[Elinikon](https://www.openstreetmap.org/node/6177290870) is mapped inside
[the Delijorgji block](https://www.openstreetmap.org/way/659792494) with
an explicit Rruga e Kavajës address. Its display follows the corresponding
edge, just outside the procedural relief. Both games reserve that opening.
The store is a pastry shop in version 3 of the extract. The fitted window,
size and colours are estimates. No pavement seating is inferred from coffee
service. A café POI inside the Namazgja mosque outline was left unmounted
because its public entrance is unverified.

The slender illuminated lintel and pale piers at PizzArte use two IrdiIs views
from February 2026, [1044f71a](https://panoramax.xyz/#pic=1044f71a-8525-4ffb-a937-bfdb0f0ac5ce)
and [b2dacee3](https://panoramax.xyz/#pic=b2dacee3-12ac-489b-93a7-e67310ada5f6).
Only the matching Luigj Gurakuqi frontage receives those details. The source
photographs remain external. Reproduce with the commands above.

### Rechecking the 78 unresolved entrances and displays

The follow-up pass accepts the existing 12 cm and 13 cm mounting planes.
[AB Salon](https://www.openstreetmap.org/node/12122764221) now fits on its
original wall. The compiler checks the remaining cases against the glazing
depth of each kit and the width register for market inserts. Thirteen had
lettering only. Five more involve the outer trim band, with no pane crossing
the road. These five still need a trim review.

For eight blocked door approaches and 51 displays crossing the roadway, a
raised plaque retains the exact mapped name on the original host. A plaque
requires a matching source name and host polygon. Its bottom edge is above
2.45 m. It reserves no doorway and contributes no ground-level shop kit.
These markers represent businesses whose precise entrances remain unknown.
The plaque design and height are game artwork. The two clients still share
the same source register. The terrace and counter checks remain separate.

### Street detail budget

The full renderer now reserves enough instances for the heaviest possible
selection of each shape and its close trim, subject to the existing limits.
The four main batches reserve 6,365 matrices in the city test fixture,
previously 27,168. At local x 214, z −235 their active ranges contain 1,886
matrices in normal mode and 603 in battery mode. The first GPU allocation
still creates complete buffers. Subsequent changes mark only the populated
prefix of each matrix, colour or per-instance attribute for upload. These
are Three.js allocation and dirty-range counts, independent of device FPS.
See `retailBatches.navigation.test.ts` and `coffeeCounters.navigation.test.ts`.

### Harli sliding glass detail (local candidate)

The architect's [2022 Barrikadave project](https://studioarch4.com/portfolio_page/harli-coffee-3/) identifies a glazed frontage with movable sections and an exterior seating area. The existing mapped Harli bay receives two narrow vertical dividers and two horizontal track profiles on its fixed display pane. The three-leaf arrangement is a visual interpretation of the design description, not a survey of the installed rails. The external source photos are not copied into the game. The existing facade, sign, cloth, door opening and pavement furniture remain unchanged. This adds four box instances to the existing close trim batch (48 box triangles when admitted), no new batch, material or downloaded texture. No additional terrace seating is inferred from this reference: the documented sidewalk clearance still decides which placements can be admitted.

The `NineShopFinish.navigation.test.ts` fixture checks that the new rails stay inside the fixed pane and avoid the neighboring door, including unchanged cloth and original parts. Full WebGL image and physical-device performance comparison remain release gates.
