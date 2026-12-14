# Outdoor seating across Tirana

The shared street layer indexes 258 table groups across 126 distinct businesses in the unblocked city. This count includes 24 central groups, 199 groups for 67 other game facades, and 35 single tables at independently mapped venues. Three of the 202 district candidates yield to existing fixtures in this configuration. Special garden models and takeaway counters are separate. Each business retains a consistent chair design and parasol colour.

The district dataset retains the first 122 table positions. Additional placements first try the empty side of an entrance, then further rows. The maximum is four groups per business. A pedestrian path, steep surface, existing bench, shop door or intervening building rules out an extension. Thirty-five named ground-level businesses outside the storefront registry have explicit outdoor seating tags and an unobstructed source point. Only a single table is placed at each of those nodes. The game does not add an inferred sign or building at those locations.

## Close views

The three procedural styles use bentwood, woven seats or metal crossbacks. Table service, chair frame, canopy seams and edging vary together. A low timber platform closes the vertical gap at pavement edges. Close seating is available as soon as a table comes into view, including if the distant GLB fails to load. A middle mesh bridges the change to the lightweight distant GLB. At most four tables are fully detailed and at most ten use either detailed mesh. On battery mode these caps are two and five. The far asset, cloth and furniture share the same 22-site budget, reduced to ten on battery.

Two nearby seated visitors reuse the existing [population models and licence](../webapp/public/assets/tirana-streets/population/ATTRIBUTION.md). The game poses each private rig once with the same limb solver as the vehicle occupants, then blends two solved arm poses with head turns and nods. One guest gestures while the other listens. The venue ID selects one of eight clothing palettes and the phase of their conversation. The two underlying city avatars are reused. See [shop paving](tirana-shop-paving.md) for the terrain and pavement support checks. Visitors stay with their selected table as the camera moves within its close range. Battery mode skips the guest requests and reduced motion freezes the small movements. These visitors have no collision bodies or gameplay roles.

## Evidence and limits

The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) of 12 December 2026 is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extract timestamp and SHA-256 are in `outdoorRows.mjs`. Each facade row records the game shop ID, public OSM element and version, host building ID, table centre, orientation, facade centre and facade clearance. An outdoor seating tag supports the presence of seating. The table count, street-facing layout, fittings and colours are game art. A seat could actually be in a rear courtyard.

Join by OSM element, name and amenity. Drop incompatible levels, private sites and mismatched tenants. The offline compiler checks building, street, walkway, door, tree, street fixture and river clearances. Course-specific exclusions and competing tables and counters are checked at scene creation. The separate [awning census](tirana-shop-awnings.md) also includes businesses without a confirmed seating area.

| Inspection point | Facade centre in game metres (x, z) |
| --- | --- |
| Mulliri i vjeter | −151.50, 314.10 |
| Bar Kafe Moni | 462.41, −159.52 |
| Sophie, near Pazari i Ri | 451.27, −274.71 |
| New Bulevard | −149.56, −984.14 |
| Luna Coffee | −1131.95, −2755.38 |

## Regeneration

Run from the project root with Python 3.11+, pyosmium and Node 24. Regenerate the taxi rank and bench data first if their sources change. Neither game requires the PBF or pyosmium.

```sh
python3 webapp/scripts/tirana/extract_outdoor.py albania.osm.pbf > /tmp/tirana-terraces.json
node webapp/scripts/tirana/compileTerraces.mjs /tmp/tirana-terraces.json
node --test test/tiranaDistrictTerraces.test.mjs
npm run test:navigation --prefix webapp -- OutdoorCafeLayer OutdoorCafeModel ShopAwnings
```
