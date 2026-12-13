# Mapped street kiosks and specialty windows

Tirana 27 and Tirana Racing use the same `WorldEnhancements` layer. The Nënë Tereza and Myslym Shyri booths remain unchanged. Thirty additional compact kiosks are anchored to existing `shop=kiosk` nodes at locations including Petro Nini Luarasi, Ali Demi, Durrësit, Kavajës, Ismail Qemali, Dibra and the Bajram Curri, Gjergj Fishta and Zogu i Parë boulevards.

The positions come from the archived [OpenStreetMap data](../webapp/src/games/tirana-city-source/DATA-LICENSE.md) © OpenStreetMap contributors, ODbL 1.0. Street comments identify nearby roads for review. Orientation, canopy colours, proportions, magazines and packaged goods are authored scenery. A shop tag does not establish the current appearance, opening hours or operator.

The 19 additional pedestrian railing ways yield 440 panels covering 803.32 metres. `webapp/scripts/compile-tirana-pedestrian-rails.mjs` verifies the archive fingerprint before rebuilding the shared layer. The asset uses a close model and a simplified distant model. The sign shader reads the same alpha outline on both sides. Only the front carries text.

The curated list uses a 1.30 m enclosing radius, including the hood. Tests check the archived road, pedestrian and cycle corridors, buildings, water, canopy trunks, bus stops and all 20 active track ribbons. Runtime placement requires the original pin and tag and rejects the active race ribbon. One pool of three instanced batches handles the whole list within 52 m on Battery and 110 m otherwise.

| Existing frontage set | Display plans before | Display plans after |
| --- | ---: | ---: |
| Main shops | 245 | 307 |
| Other commercial frontages | 494 | 706 |
| Arterial shops | 255 | 375 |
| Total | 994 | 1,388 |

A comparison against `54d3b10` found 394 distinct IDs with newly eligible shop interiors. The counts below use straight-line distance to each Free Protest starting point. Nearby areas overlap, so a shop can appear in more than one row.

| Starting area | New eligible displays within 250 game metres |
| --- | ---: |
| Skënderbej | 14 |
| Piramida | 7 |
| Dajti | 7 |
| Teatri | 17 |
| Toptani | 19 |
| Bashkia | 5 |
| Durrësit | 13 |

These totals count eligible window plans in the three source lists before camera or race filtering. Of the 394 additions, 164 use electronics fixtures, 68 use book or gift displays and 56 use lit boutique cases. The remaining entries match existing office and boutique rooms. The fittings appear on a separate depth plane in the existing window shader. They reuse the local interior atlas, the pane geometry and the four existing instance values. Estimated adjacent footprints and bespoke entrances retain the established exclusions.

```sh
node --test --test-isolation=none test/tiranaStreetKioskPilot.node.mjs test/tiranaShopWindows.test.mjs
npm run test:navigation --prefix webapp -- StreetKioskPilotLayer.navigation ShopWindowLayer.navigation
```
