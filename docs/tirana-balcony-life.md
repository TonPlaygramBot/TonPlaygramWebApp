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

## Apartment interiors and geraniums

At close range the Blender glazing previously covered the layered curtains and blinds visible from farther away. `homeWindows.ts` gives the near glass the same district, column and storey code that the city uses for the distant pane. The code sets the height of the roller blind and the draw of the curtains. It also lets the existing night lighting select whole rooms on angled streets. Two projected depths behind the glass give the lamps and the framed prints or bookshelves a slight parallax as the camera moves. The glass and its frames keep the original geometry. The interiors are original artwork on the glass, with no navigable rooms or new lights.

Both game worlds give the same inventory when their active height overrides are applied to the shared facade catalogue. We counted eligible `window_bay` instances once per host, including all elevations. The hosts occupy 100 different 250 m map cells, using each source polygon's first vertex as the cell key. Examples include Rruga Loni Ligori, Rruga Sulejman Pitarka, Bulevardi Migjeni, Rruga Ali Demi and Bulevardi Zogu i Parë.

| Residential detail | Candidate count |
| --- | ---: |
| Apartment and residential buildings with mapped storeys | 419 |
| Upper panes with a room code | 117,909 |
| Panes behind a balcony, excluded from sill planting | 18,863 |
| Geranium boxes on bare sills | 24,846 |

Eligibility requires an explicit residential type and a usable mapped storey grid. Named buildings, shop and office hosts, authored parts, the dedicated eastern wall segments and protected materials retain their glazing. The flowers and interiors illustrate ordinary residential life without asserting what is inside a particular home.

The rooms add one unsigned byte per window slot to the existing glass batch. The ordinary and battery budgets remain 900 and 320 nearby panes. Room detail fades between 38 and 82 m. A single optional instanced draw places up to 64 viewer-facing flower boxes nearby, or 18 on battery. Each original ceramic planter and its leaves and flowers share the same 91-triangle geometry. No separate texture, network asset or per-frame animation loop is required.

## Local checks

Run `npm run test:navigation --prefix webapp -- HomeWindows.navigation BalconyLife.navigation EastBalconies.navigation` for mount bounds, visibility limits, motion controls, disposal and legacy wall ownership.

Run `node --test --test-isolation=none test/tiranaApartmentFacadeLayers.test.mjs test/tiranaCityCompletionRuntime.test.mjs test/tiranaCityFacadeArchetypes.test.mjs webapp/src/games/tirana-city-completion/facadeLowHomes.test.mjs` for the existing shared glazing and rendering contracts.
