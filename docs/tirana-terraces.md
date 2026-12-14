# Outdoor seating across Tirana

## Access review on the shared map

The previous placement check protected the centre of a façade. Standard food shops put their door at 30% of the opening width to the right of that centre. The neighbourhood model uses a 1.04 m offset on its 4 m kit, scaled by the storefront width. Arterial models have a middle door. The compiler and full game renderer now use the appropriate entrance for each family. The largest table assembly, canopy and deck fit inside a 1.05 m radius. We reserve a 1.20 m passage for 2.65 m in front of the shop and a 1.20 m strip along the road mask, including bend extensions. These distances are game constraints.

Of 259 previously active ordinary table groups, 106 intersected the revised clearance envelopes, including 23 on the inner pavement. Such an intersection signals a placement risk, not necessarily a physical mesh intersection. Mon Cheri (node 7791466843) and Dorgen (node 10101347147) now use the free side of the entrance. The point for Dua (node 10101347145) lies inside the restored building and no longer gets its own outdoor table. The patio tag on Mulliri i vjeter (node 4527199791) is insufficient evidence for kerbside furniture.

After regenerating with the current business records, the district table registry contains 131 candidates at 61 venues and 31 independent points. The default map renders 185 groups at 117 venues, with 25 central groups, 129 from the district registry and 31 independent tables. Two district candidates lose priority to existing fixtures. A moved or removed district opening invalidates its previous table positions. Both games recheck the current buildings, entrances, pavement, competing fixtures and race exclusions before showing a group. Custom gardens, counters and authored terrace models are separate.

## Close views

The three procedural styles use bentwood, woven seats or metal crossbacks. Table service, chair frame, canopy seams and edging vary together. A low timber platform closes the vertical gap at pavement edges. Close seating is available as soon as a table comes into view, including if the distant GLB fails to load. A middle mesh bridges the change to the lightweight distant GLB. At most four tables are fully detailed and at most ten use either detailed mesh. On battery mode these caps are two and five. The far asset, cloth and furniture share the same 22-site budget, reduced to ten on battery.

Two nearby seated visitors reuse the existing [population models and licence](../webapp/public/assets/tirana-streets/population/ATTRIBUTION.md). The game poses each private rig once with the same limb solver as the vehicle occupants, then blends two solved arm poses with head turns and nods. One guest gestures while the other listens. The venue ID selects one of eight clothing palettes and the phase of their conversation. The two underlying city avatars are reused. See [shop paving](tirana-shop-paving.md) for the terrain and pavement support checks. Visitors stay with their selected table as the camera moves within its close range. Battery mode skips the guest requests and reduced motion freezes the small movements. These visitors have no collision bodies or gameplay roles.

## Evidence and limits

The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) of 12 December 2026 is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extract timestamp and SHA-256 are in `outdoorRows.mjs`. Each facade row records the game shop ID, public OSM element and version, host building ID, table centre, orientation, facade centre and facade clearance. An outdoor seating tag supports the presence of seating. The table count, street-facing layout, fittings and colours are game art. A seat could actually be in a rear courtyard.

Join by OSM element, current name and amenity after applying the retail review. Drop incompatible levels, private sites and mismatched tenants. The offline compiler checks building, street, walkway, door, tree, street fixture and river clearances. Course-specific exclusions and competing tables and counters are checked at scene creation. The separate [awning census](tirana-shop-awnings.md) also includes businesses without a confirmed seating area.

| Inspection point | Facade centre in game metres (x, z) |
| --- | --- |
| Dorgen | 257.67, −170.09 |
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
npm run test:navigation --prefix webapp -- coffeeCounters.navigation OutdoorCafeLayer OutdoorCafeModel ShopAwnings
```

### Wall awnings and table parasols

The same door index tracks the visible forward reach of the standard shop and
regional café awnings. For a table within 75 cm of its host awning in plan,
the client keeps the deck, paired seats and drink service but omits the
parasol. The 75 cm envelope allows for the width of the cloth at awning
height, slope and deck offset. It is a rendering clearance. The sheltered
geometry is shared and loaded on demand. It stays visible across the LOD
transition so a distant parasol does not pop back through the wall canopy.
The source seating positions and pedestrian clearance are unchanged.
