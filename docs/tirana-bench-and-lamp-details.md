# Street furniture in Tirana 27 and Racing

The shared scenery now selects a complete bench for each retained seat on the first visible frame. The previous layer requested one timber model after a bench came into range, always used the same material and backrest, and placed the feet at a fixed height. The new layer uses original procedural kits matching the local facing and nominal 1.65 m width of the existing asset. The GLB remains in the asset directory. Each kit includes supports, shadows baked into vertex colours and fitted slats or beveled stone courses. The seats stand at the terrain height plus the local pavement offset. The gameplay collision map, street network and race route are unchanged.

## Coverage

The compiler starts with the existing public realm spacing rules and the square garden ownership list. This leaves 3,400 older bench records. It admits 19 new local OSM records with a clear area near a pedestrian path. Each candidate has an oriented footprint, including the width of the backrest. The solver checks streets, cycleways, buildings, water, trunks, lamp and transit sites, and previously fitted benches. It adjusts 457 seats by up to 2.01 m including rounding. It omits 131 old seats with no fitting location, leaving the original source data intact. The resulting inventory includes 3,288 distinct source IDs. The 681 seats above ordinary paving use the additional local curb or ramp height.

| Finish | With backrest | Without backrest |
| --- | ---: | ---: |
| Timber | 2,395 | 531 |
| Stone or concrete | 129 | 205 |
| Metal | 14 | 14 |

The artist's interpretation follows materials and backrests where tagged. Defaults are timber and a backrest. Dimensions are estimates from capacity, spacing and available space. The checked extract gave no explicit compass bearings. The compiler estimates yaw from adjacent rows or nearby paths, preferring the pedestrian side. Six candidates lacked either reference and used the original orientation. This inventory does not count the separate park and central garden models.

The existing lighting registry has 13,723 fixtures. Of these, 815 have an OSM pole anchor and 12,908 are existing road-based estimates. The close layer adds pedestal collars, tapered fasteners, curved metal arms, cooling fins, reflector housings and lens surrounds. It preserves the single eight-arm Lana fixture and keeps its original crown geometry. Existing point light limits, night colours, illumination curves and movement rules still apply.

## Runtime limits

- Up to 48 seats from six instanced kits within 200 m. Battery mode allows 24 within 110 m and disables seat shadow casting. A race ribbon still excludes sites with a 1.1 m clearance.
- Two shared geometry batches serve up to 32 close lamp poles within 90 m or 12 within 48 m in battery mode. The distant lamp heads remain the low-cost version. The existing street and shop light pool remains bounded at ten.
- The limits above describe draw budgets. They are independent of device frame-rate measurements.

## Source and reproduction

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The offline [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) dated 12 December 2026 has SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. See [lamp references and estimation rules](tirana-night-street-lamps.md) and [central seat curation](tirana-public-realm-1127.md). No street photographs or third-party models were added.

Run from the repository root with pyosmium, Python 3.11+ and Node 24.

```sh
python3 webapp/scripts/tirana/extract_bench_details.py /path/to/albania.osm.pbf > /tmp/benches.json
node webapp/scripts/tirana/compileBenchDetails.mjs /tmp/benches.json
npm run test:navigation --prefix webapp -- StreetFurniture --maxWorkers=1 --minWorkers=1
node --test --test-concurrency=1 test/tiranaLightingSigns.test.cjs test/tiranaUrbanDaylight.test.mjs
```
