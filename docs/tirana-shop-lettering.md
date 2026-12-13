# Street-level glass in Tirana 27 and Racing

The shared street layer puts a small etched trade emblem on the fixed window and a weekly card on the door where the map has a readable schedule. There are 16 original drawings, including the loaf, coffee cup, scissors, book and flower. The existing fascia, shop name, product displays, counters and traffic clearances stay in place.

## Coverage

In the street-life, arterial, local shop and neighbourhood registries, 2,221 distinct tenants qualify for at least one print, before per-route exclusions, streaming and distance budgets. Of these, 2,110 have a trade mark, 309 have a weekly plate and 198 have both. This count measures potential placements on the existing game models. It excludes unanchored frontages, estimated neighbouring footprints, missing doors and unsuitable opening sizes. A shop without an explicit matching trade keeps its own display without generic wording. For example, only a mapped pharmacy gets the FARMACI inscription.

The hours index covers 318 tenants with 139 distinct weekly patterns. A record alone does not create a door. The source contains more records than supported doors. The game shows the recorded schedule as scenery. It does not infer opening status, animate shop closures or guarantee current hours. The glass artwork and reflected buildings are artistic interpretations. The view-dependent reflection is a shader pattern in continuous window space, with the existing night and distance fades. There is no additional scene render.

## Source and refresh

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [Albania extract from Geofabrik](https://download.geofabrik.de/europe/albania.html) is dated 12 December 2026 and has SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Rebuild with Node, Python and pyosmium from the repository root.

```sh
python3 webapp/scripts/tirana/compile_shop_hours.py /path/to/albania.osm.pbf
npm run test:navigation --prefix webapp -- ShopLettering ShopWindowLayer
```

The extractor matches the exact OSM object type and ID, including IDs with game-specific prefixes. It accepts short weekly ranges, split shifts, closed days and 24/7. The entire expression must fit on three rows. Complex holiday rules and partial matches are skipped. Regenerate after changing the registry and check the atlas capacity and the site counts.

## Rendering

A single instanced draw per active layer shares a lazily created 1,536 px texture with the other layers. The budget is 48 prints within 28 m or 16 within 14 m in battery mode. The parent transform places the prints 6 mm above the glazing. Width scaling of the existing four-metre street kits is compensated so the text keeps its proportions. Artwork is allocated only for the first nearby eligible tenant, and the final consumer releases the texture. The existing glass and shop keep working in environments without the 2D drawing API.
