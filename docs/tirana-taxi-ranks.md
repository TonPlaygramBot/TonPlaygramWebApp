# Tirana taxi ranks

Tirana 27 and Racing use the same 72 rank signs. Fifteen also have a yellow sedan in a marked bay. The sign design, car and markings are original procedural scenery. The positions are based on mapped ranks. Vehicle occupancy, paint and markings are artistic estimates. These cars do not affect traffic, collisions or playable vehicles.

| Street | OpenStreetMap ID | Sign X, Z | Bay X, Z |
| --- | --- | --- | --- |
| Çamëria | [4545057672](https://www.openstreetmap.org/node/4545057672) | −215.827, 22.498 | −219.462, 21.202 |
| Luigj Gurakuqi | [4637479820](https://www.openstreetmap.org/node/4637479820) | 300.549, −142.553 | 303.356, −144.814 |
| Bulevardi Zogu i Parë near the former station | [4551484176](https://www.openstreetmap.org/node/4551484176) | −185.640, −890.337 | Sign only |
| Haxhi Hysen Dalliu | [4551484161](https://www.openstreetmap.org/node/4551484161) | −218.052, −891.304 | Sign only |

## Source and clearance

Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) is the same file used for the [northern transit pass](tirana-northern-transit.md), dated 2026-12-12 21:21:21 UTC. There were 74 taxi nodes and one area. The compiler preserves each source ID and the original point or polygon centre. Of the 72 accepted sites, 39 signs keep the exact point. The others shift up to 3.85 m on the same side of the road. Nodes 6312733646, 11147220714 and 11420978508 had no eligible placement.

The compiler tests oriented footprints against roads, paths, buildings, water, walls, trees, fixtures, existing transit stops, parking bays and parked gameplay vehicles. Cars also avoid park polygons and allow an extra 2.03 m beyond the mapped carriageway. A rank can have a sign even if the bay cannot fit. Racing excludes either footprint when the active course needs that space.

The shared transit update submits up to two additional instanced draws. A nearby rank triggers geometry generation. Normal quality shows up to 12 signs and three cars within 155 m. Battery mode limits the view to six signs and one car within 84 m and suppresses cast shadows. Neither model requires image requests or downloaded meshes.

## Regeneration

Use Python 3 with osmium, Node 24 and the local source PBF. Compile after rebuilding the [transit sites](tirana-northern-transit.md).

```sh
python3 webapp/scripts/tirana/extract_taxi_ranks.py /path/to/albania.osm.pbf > /tmp/tirana-taxi.jsonl
node webapp/scripts/tirana/compileTaxiRanks.mjs /tmp/tirana-taxi.jsonl
node --test test/tiranaTaxiRanks.test.mjs
npm run test:navigation --prefix webapp -- TaxiRankLayer NorthernTransitLayer --maxWorkers=1 --minWorkers=1
```
