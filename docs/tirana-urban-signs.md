# Tirana 27 and Racing · roadside signs

The urban extract contains 561 stop nodes, 70 give-way nodes, 55 speed signs and 515 bus stops. The existing city-completion catalogue already represents 509 stops, 62 give-way controls and 49 speed signs. Street Life owns the transit platforms. The extract extends beyond the playable bounds, so these counts describe source coverage.

The shared street layer adds 1,155 mounts across 1,004 eligible nodes before route-specific race exclusions.

| Type | New mounts | Evidence |
| --- | ---: | --- |
| Pedestrian crossing | 593 | Explicit zebra markings or references on unsignalled crossings, facing legal approaches |
| One-way entry | 557 | Explicit one-way way at a shared junction with an incoming cross street |
| Stop | 4 | Directed control nodes absent from existing fixtures |
| Speed limit 50 | 1 | Directed speed sign node absent from existing fixtures |

The stored node, way and arm identify each approach. The blue crossing and one-way plates are original interpretations of mapped road features. Exact physical sign designs and pole locations are unverified. The offline tool places each sign on the right kerb, clear of traffic, paths, buildings, fixtures, paired junction names, water and known boundary panels. It skips ambiguous junctions and legacy centre streets that lack source node identifiers. Shared traffic rules, collisions and driving behavior are unchanged.

The renderer shares a single 512×512 canvas atlas and material across the four shapes. It draws up to 24 visible signs within 115 m, or 12 within 64 m in battery mode. Each active shape uses a single instanced draw including the grounded steel tube, mounting rails, metal rear and enamel front. The same race-track exclusion as other street furniture keeps the course clear.

## Rebuilding

Run `node webapp/src/games/tirana-street-detail/urbanSignsCompile.mjs` after regenerating the original paired junction positions and before compiling destination signs and additional name plates. It checks the SHA-256 of the split `assets-source/tirana-urban/source.osm.json.gz` extract. Run `node --test test/tiranaUrbanSigns.test.mjs` and `npm run test:navigation --prefix webapp -- UrbanSigns` for directions, source associations, placement and rendering lifecycle.

Road data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Artwork and mesh profiles are authored in `UrbanSigns.ts`.
