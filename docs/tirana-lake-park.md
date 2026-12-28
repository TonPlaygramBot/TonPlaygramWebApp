# Tirana Artificial Lake paths and woodland

The shared map uses the 26 December 2026 [Albania extract](https://download.geofabrik.de/europe/albania/albania-261226.osm.pbf) from Geofabrik. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extraction script checks SHA-256 and the integration test checks each centreline against the ordered node IDs and projected centimetre coordinates.

## Cycling

These are lengths along existing game paths before gaps for crossings, other walking routes, water, buildings, fixtures, road margins and race traffic. Pigment, markings and untagged widths are visual estimates.

| Location | OSM ways | Use | Metres |
| --- | --- | --- | ---: |
| Dam | 38151169 | 2 m dedicated | 588 |
| Northern park | 1163866756 | 2 m segregated bicycle surface | 1,627 |
| Southern circuit and links | 1132533702 through 1132533707 | Dedicated, including two one-way sections | 315 |
| South shore and eastern park | 620571650, 1571788787, 1163866755 | Shared walking and cycling | 3,972 |

The 799 sections use the existing road vertices. The eastern extension of 620571650 is now 1571788787. The first two revised sections of the latter do not match and remain unpainted. On 1163866755 the junction node changed from 5863083680 to 4678477850 at the same position. The shared asphalt uses a walker and a bicycle together without a centre line or direction arrows. Park paths never receive concrete separators or new traffic links.

## Woodland

The game now estimates 562 tree positions inside one forest and eight woodland outlines. OSM defines the wooded areas. Individual positions, heights and crown sizes are estimates. The offline fit leaves room around paths, roads, buildings, water, benches and existing trees. The shared tree layer and both street collision engines use the same positions. Racing reads the tree registry directly.

To regenerate from the repository root, install Python osmium and provide the archived extract.

```sh
python3 webapp/scripts/extract-tirana-lake-park.py /path/to/albania.osm.pbf
node webapp/scripts/fit-tirana-lake-woods.mjs
node --test test/tiranaLakePark.test.mjs
```
