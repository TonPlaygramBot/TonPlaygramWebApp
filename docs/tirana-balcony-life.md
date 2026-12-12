# Tirana 27 and Racing · apartment details

Both cities already place the same Blender balcony assembly on residential buildings in `FacadeCompletionLayer`. The new laundry, planters and sun blinds are original procedural artwork. They use that assembly's local coordinates so switching between the baked and GLB versions keeps a flat's details stable. Only an admitted balcony can own a decoration. Road geometry, building silhouettes, colliders and street-level doors keep their existing positions.

The map comes from the repository's existing [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) data under ODbL. The objects illustrate everyday residential use. They provide no evidence about individual residents or surveyed balcony contents.

## Coverage in the retained map

We counted `balcony_bay` placements for each eligible building in the shared near-facade catalogue, using the resolved heights from each game's world in turn. Both returned the same totals. Samples include Rruga Asim Vokshi, Rruga e Kosovareve, Rruga Ali Demi and Bulevardi Migjeni.

| Stable decoration | Candidate mounts |
| --- | ---: |
| Washing line with cloths or shirts | 4,982 |
| Flower boxes on rails | 5,124 |
| Striped sunshade, sometimes with a planter | 3,501 |
| Original undecorated balcony | 7,563 |
| Total | 21,170 |

The 13,607 decorated positions span 409 buildings. Each position has a stable variant derived from its city coordinates. The camera selects nearby visible sides of the building. The maximum is 56 decorated balconies within 72 metres or 16 within 39 metres on battery. One shared draw reuses a vertex buffer across nearby blocks. Moving cloth has fixed pins and a constrained hem. Reduced motion and battery mode keep cloth still. These counts describe eligible art, independent of camera visibility.

The dedicated upper-level work on 60 Petro Nini Luarasi and Todi Shkurti façades owns its original wall segments. The shared anchor catalogue checks building ID, height, source levels and edge midpoint. Generic AC units and balconies yield to those faces while aligned base windows remain. Adjacent walls still use their original kits. Elsewhere, apartments with a known storey grid use that grid in place of the regional eight-tier overlay.

## Local checks

Run `npm run test:navigation --prefix webapp -- BalconyLife.navigation EastBalconies.navigation` for mount bounds, visibility limits, motion controls, disposal and legacy wall ownership.

Run `node --test --test-isolation=none test/tiranaApartmentFacadeLayers.test.mjs test/tiranaCityCompletionRuntime.test.mjs test/tiranaCityFacadeArchetypes.test.mjs webapp/src/games/tirana-city-completion/facadeLowHomes.test.mjs` for the existing shared glazing and rendering contracts.
