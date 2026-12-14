# 9 Katëshet and Ushtari i Panjohur

## Source and scope

The local Albania extract is from Geofabrik, dated 2026-12-12. SHA-256 is
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under ODbL 1.0. The map date does not establish that each business is still
open. Google Street View required a verification challenge. No new panorama,
tenant photo or Google texture was used.

Seven previously unrepresented shop openings and one high sign use the
following point IDs. Positions follow the existing buildings in both game
worlds. Coordinates, projections and bounds checks are in
`webapp/src/games/tirana-street-life/nineFrontages.mjs`.

| OSM node | Tenant | Host way | Game treatment |
| --- | --- | --- | --- |
| 5922575598 | Armir Farma | 682795153 | Shares the north wall with Ópa |
| 10101347122 | Harli | 682795153 | Recessed court |
| 5418315322 | Pastrim kimik | 682795153 | Adjacent angled wall |
| 10101347145 | Dua | 682795152 | Preserves the existing courtyard table |
| 7214507485 | Europa Caffe | 470177345 | Faces the pavement instead of the shared wall |
| 4405609589 | Tirana Bank | 404972881 | Frontage along Luigj Gurakuqi |
| 12090355265 | Alliverishi | 695679633 | Short external return |
| 11182219611 | Rozafa Tuna | 695679633 | Lettering only above the service lane |

For the last entry the existing road width intersects the building shell.
The high sign keeps the entire ground floor free. It does not change the
other mapped Rozafa location. The missing wall at the point for Oriole is
still unresolved. The nearest retained edge was around 14 m away. The
second point near Mon Cheri was treated as a duplicate for this pass.

## Rendering

The full StreetLifeLayer owns these storefronts. Construction of each bay
requires the exact edge and a matching host. Existing tenant IDs and
overlapping openings take priority. The facade relief and the shop layer
respect the same racing exclusion. No new collision or vehicle objects
are created. Coloured mouldings, brass details, cloth, pendants and the
lettering designs are interpretations. The original packaged artwork is
retained. Mon Cheri samples a tighter rectangle of its existing image.

The 38 window models and one high sign in this pass reuse the existing
shop batches. Their signs get a two-by-two slot in the existing texture.
Other signs retain single slots. The mobile limit of 4096 pixels per
dimension still applies. The reallocated rows can slightly reduce cell
height for ordinary signs in a full atlas. This does not add a second
texture, sampler or draw call.

## Checks

Run these commands from the project root.

```sh
npm run test:navigation --prefix webapp -- NineShopFinish retailStreet ShopClearance ShopAwnings ShopLettering --maxWorkers=1 --minWorkers=1 --testTimeout=120000
node --test --test-isolation=none test/tirana{CentralShopping,DistrictTerraces,OutdoorCafe,OldTownExterior,OldTownPublicRealm,ReviewedPetroFrontage,ShopFixtures,ShopPaving,ShopShowcase,ShopTerrain,ShopWindows,StreetLife,AliDemiRecreation,MappedBusinessFascia}.test.mjs
```

For visual review in the shared city, follow the shop row south from
Mon Cheri to Harli, Dua and Europa Caffe. Compare the facade, the
balconies upstairs, and the displays on the two sides of Luigj Gurakuqi.
The small WebGL viewer supplied for review shows the window kits alone
and omits sidewalk occupants. The city gallery uses the game renderer.
