# Ushtari i Panjohur, 9 Katëshet, Pazari i Ri and Hoxha Tahsin

The shared `OldTownPublicRealmLayer` adds close-up detail to existing owners in Tirana 27 and Racing. Street geometry, sidewalk permissions, routes, colliders, business names and mission positions stay unchanged. Existing [market architecture](tirana-old-town-exterior.md) and [public-realm coverage](tirana-old-town-public-realm.md) remain in place.

## Market pavilion

The four corners of [way 623438669](https://www.openstreetmap.org/way/623438669) agree to the centimetre with version 5 of the archived way, tagged as the municipal fruit and vegetable market and a roof. The [AADF project](https://www.aadf.org/sq/project/tid-tirana/), [municipal listing](https://tirana.al/artikull/pazari-i-ri) and [EU Mies Awards project record](https://eumiesawards.com/heritageobject/new-baazar-in-tirana-restoration-and-revitalization/) are the existing photo references for the open steel and glass pavilion.

The added lattice, purlins and suspension points follow all four existing roof slopes. Eight stepped displays sit inside the two open ends, with individual timber slats, striped canvas shades, scales with hanging bowls, fruit, leaves and Albanian labels. The original 16 tables and 48 trays retain their positions and gain extra produce. The main aisle stays clear. Stall layout, seasonal produce, fixture colours, measurements and the original painted lettering are artistic estimates. No business opening, price, brand endorsement or current signage is implied.

Four additional draws cover the market at close range, including one locally drawn 512 × 1024 inscription atlas. The booth structure and signs appear within 180 m, or 100 m on battery. The produce and small parts use 78 m and 44 m. No point lights, network requests or downloaded imagery are needed. A race ribbon intersecting the pavilion clearance excludes the added displays.

## Neighbouring streets

- The other sides of the existing [Ushtari i Panjohur](https://www.openstreetmap.org/node/3006044550) plinth continue its seven stone courses. The sculpture and relief are unchanged.
- The four [9 Katëshet footprints](tirana-old-town-exterior.md) get individual railing stanchions, shutters, planters and fabric shading on their west-facing upper floors, above the shop layer.
- The existing [eight-space stand](https://www.openstreetmap.org/node/6847572247) receives two parked bicycles. A third is mounted on the existing [Pilot.al](https://www.openstreetmap.org/node/4464782049) bicycle shop on Rruga Luigj Gurakuqi. Counts, styles and display positions are illustrative.
- The island equipment and underside of the existing [Bolv-Oil canopy](https://www.openstreetmap.org/way/735269860) on Rruga Hoxha Tahsin receive trim, recessed light housings and detailed service equipment inside their existing dimensions.

The current source includes both [Luigj Gurakuqi's right-side lane](https://www.openstreetmap.org/way/174414678) and a newer [separate two-lane asphalt way](https://www.openstreetmap.org/way/1569568051). Its alignment partly overlaps the earlier game's estimated offset. The [Hoxha Tahsin way](https://www.openstreetmap.org/way/680671986) specifies a track on the left, without independent geometry for that stretch. This pass retains existing cycling geometry, including the [Rruga e Dibrës cycleway](https://www.openstreetmap.org/way/670005929). The [subsequent central cycleway update](tirana-central-cycleways.md) resolves the overlap in the shared street renderer.

Geography © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The check used the local Albania PBF, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`, in the game's existing origin and metre projection. All additional geometry and artwork are original. No fresh Street View photographs were reviewed for this local pass.

## Verification

Run `npm run test:navigation --prefix webapp -- PazariMarket.navigation --maxWorkers=1 --minWorkers=1` for the new geometry checks. Existing Node coverage is in `test/tiranaOldTownExterior.test.mjs` and `test/tiranaOldTownPublicRealm.test.mjs`. The public-realm Node test needs `polygon-clipping` resolvable at the repository root, although the project currently declares it under `webapp`.
