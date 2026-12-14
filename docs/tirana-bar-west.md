# Bar West and AMO SUSHI at Twin Towers

The player identified the former Bar West bay on [the north tower](https://www.openstreetmap.org/way/295492165) as the sushi restaurant. Both games now use the existing AMO SUSHI name from the dated boulevard reference below on this bay. One sign on the angled tower wall replaces the duplicate assignment on the flat podium. The restaurant has timber reveals and two windows showing one continuous restaurant scene.

The [OSM café node](https://www.openstreetmap.org/node/12779107687) records outdoor seating. Its position falls inside the tower and the map provides no separate café polygon. [Matilda Karçanaj’s photograph](https://www.spottedbylocals.com/tirana/west-bar/) shows the rows of tables, pale shades, light planters and a Frashëri bust in front of the seating. The [park account](https://www.spottedbylocals.com/tirana/lulishtja-vellezerit-frasheri/) also locates West by the park. The local correction establishes a separate building and awning. The photo and [the footpath beside the tower](https://www.openstreetmap.org/way/1206732215) guide the orientation. Trees obscure the July 2026 [boulevard view](https://www.google.com/maps/@?api=1&map_action=pano&pano=_d04Id4PEjUNRMr2Sw3iLg).

The original point stays in the source record. The game places a freestanding café facing the park about 11 m from the point, with a path between the café and tower. The size, position, finishes, lettering, number of seats and café interior are artistic estimates. These exterior details are visual only. No changes to routes, collision or building footprints are required. No reference photos or third-party logos are included.

A stitched cream awning covers the back of the terrace. Two parasols shade the outer tables. Three rows of four wooden tables have 24 wicker chairs and a central aisle. Eight planted boxes line the edges. The close model adds an Albanian drinks menu, crockery, sugar packets and folded newspapers. The shopfront uses the existing day and night café window atlas.

Within 54 m (29 m on battery mode), the detailed terrace and six instances of one two-table setting replace the distant furniture in two draws. They share one 512 × 512 local canvas and one opaque material. The layer releases both geometries, the instance buffer, material and canvas texture on disposal. At a distance the terrace uses the existing street batches. Track exclusions, footpaths and the cycleway stay clear.

The bank sign on building 1181044050 retains the identity and packaged artwork of [OSM node 9124938863](https://www.openstreetmap.org/node/9124938863). Its fallback and raised versions now share the same north bay, centered 10.4 m north of the wall midpoint and 3.08 m above ground. Both fit a 4.55 × 0.79 m band. The original tenant record remains intact.

Map data © OpenStreetMap contributors, ODbL 1.0. See [earlier frontage notes](tirana-pyramid-boulevard-frontage.md) and [Frashëri corner](tirana-frasheri-boulevard.md).

## Checks

- `npm run test:navigation --prefix webapp -- barWest.navigation retailNight.navigation TwinTowersFront BoulevardFronts --maxWorkers=1` checks geometry, track clearance, sign ownership, placement, distance transitions, lighting and teardown.
- `node --test --test-isolation=none test/tiranaBusinessFrontages.test.mjs test/tiranaPyramidBoulevard.test.mjs test/tiranaFrasheriBoulevard.test.mjs test/tiranaShopWindows.test.mjs` checks the related mapped entrances, tenant identities and shared atlas contracts.

## Bulevardi Dëshmorët e Kombit entrance

The game previously placed a generic brick wall between the two office towers. The retained [podium footprint](https://www.openstreetmap.org/way/1181044050) owns the main doors. Its centre stays clear of the offset bank sign. The [September 2025 Street View panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=7vLkqXCcyfEcRffe6EF5RQ&heading=260&pitch=3&fov=75) shows the light stone bands, blue glazing, metal-clad posts, gold entry lettering and the order of the adjoining fascias. The earlier panorama has a van in front of the entrance. Trees and vehicles conceal parts of the frontage. Tenant names reflect dated visual context and do not indicate current opening or occupancy.

The local model draws its own glazing, lettering and stylized reflections on one 2048 × 768 canvas. A second draw combines the fluted jambs, threshold, panel joins, column rings, canopy lights and planters. The lobby tiles and brass screen share the glazing canvas. The lettering, facade dimensions and furniture are original approximations. The lower sections of both blue-glass towers end at the shop fascia without tall fins crossing the restaurant. Existing heights, paths, traffic and colliders stay unchanged. These are visual entrances only. No Street View imagery or traced geometry is shipped.
