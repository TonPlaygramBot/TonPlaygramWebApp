# Outdoor seating across Tirana

The shared street renderer can now display 122 additional table groups at 66 named businesses. Fifty-six have space on both sides of the entrance. The central sites with existing terraces retain their original placement. Custom garden models and coffee counters take precedence. The same venue keeps its parasol colour across tables and detail levels.

## Evidence and limits

The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) of 12 December 2026 is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extract timestamp and SHA-256 are in `outdoorRows.mjs`. Each row records the game shop ID, public OSM element and version, host building ID, table centre, orientation, facade centre and facade clearance. An outdoor seating tag supports the presence of seating. The table count, street-facing layout, fittings and colours are game art. A seat could actually be in a rear courtyard.

Join by OSM element, name and amenity. Drop incompatible levels, private sites and mismatched tenants. The offline compiler checks building, street, walkway, door, tree, street fixture and river clearances. Course-specific exclusions and competing tables and counters are checked at scene creation. The existing furniture batches show at most 22 groups, including four detailed sets. Battery mode limits these to ten groups with two detailed sets.

| Inspection point | Facade centre in game metres (x, z) |
| --- | --- |
| Mulliri i vjeter | −151.50, 314.10 |
| Bar Kafe Moni | 462.41, −159.52 |
| Sophie, near Pazari i Ri | 451.27, −274.71 |
| New Bulevard | −149.56, −984.14 |
| Luna Coffee | −1131.95, −2755.38 |

## Regeneration

Run from the project root with Python 3.11+, pyosmium and Node 24. Regenerate the taxi rank data first if its source changes. Neither game requires the PBF or pyosmium.

```sh
python3 webapp/scripts/tirana/extract_outdoor.py albania.osm.pbf > /tmp/tirana-terraces.json
node webapp/scripts/tirana/compileTerraces.mjs /tmp/tirana-terraces.json
node --test test/tiranaDistrictTerraces.test.mjs
```
