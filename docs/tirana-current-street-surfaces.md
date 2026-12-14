# Street coverage in the shared Tirana world

The 12 December 2026 [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) provides a second snapshot for the frozen central map and streamed districts. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Replication time 2026-12-12T21:21:21Z. SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.

## What was compared

There are 99,544 road, path and cycle records in each shared world. Compare both endpoints at the map's centimetre precision, in either direction. Check grade, bridge and tunnel separately. Check source way, ordered nodes and highway class where the archive has them. For legacy records without IDs the geometric match is weaker and an inconsistent pedestrian or driving use excludes the pair. No street is joined by name or proximity.

| Result for game records | Count |
| --- | ---: |
| Same segment under the available checks | 96,074 |
| No identical endpoint pair | 2,651 |
| Multiple candidates | 59 |
| Different layer, bridge or tunnel | 185 |
| Way or node identity conflict | 220 |
| Changed highway class | 353 |
| Incompatible legacy use | 2 |

The separate 3,503 ground-level segments found only in the extract can include split ways, edited geometry and paths outside the original import policy. They cannot be counted as missing streets. Unresolved records retain their existing routing, elevations and positions.

The offline pass finds 6,489 unambiguous surface updates. The render inputs change on 5,911 rows spanning 142 distinct existing street labels and 59 occupied 500 m cells. This counts differences in surface, wear, side finish or attached pavement flags before clipping. A frame can show fewer visible changes. Explicit surfaces on the central map can override older name-based colours. Kalaja retains its authored promenade. Reversed source geometry swaps the side-specific tags without reversing the original game segment. The renderers still use the source object for bend lookups and polygon ownership.

The [northbound view](https://panoramax.xyz/#pic=4214ba74-b35d-4dbe-81a4-85b6416214f6) and [second approach](https://panoramax.xyz/#pic=3eb0b6cf-e790-47b8-9e31-461d1bcab915) photographs in the 27 February 2026 Panoramax sequence by IrdiIs (CC BY-SA 4.0) show the boulevard paving near the Pyramid. The herringbone detail is restricted to 11 carriageway records in source ways 458516557, 676477787, 674375203 and 733048023 with an explicit paving-stones tag. Colour, joint size, angle and wear are visual approximations. No image files or textures were imported.

## Repeat locally

Use Python 3.11 or newer, pyosmium and the same dated PBF. Run from the repository root. The published Geofabrik latest file changes over time.

```sh
python3 webapp/scripts/tirana/extract_street_segments.py albania.osm.pbf /tmp/streets.gz
node webapp/scripts/tirana/checkStreetSegments.mjs /tmp/streets.gz /tmp/roads.json > /tmp/evidence.mjs
cmp /tmp/evidence.mjs webapp/src/games/tirana-environment/streetSurfaceEvidence.mjs
python3 webapp/scripts/tirana/street_coverage_by_place.py albania.osm.pbf /tmp/roads.json /tmp/places.csv
node --test test/tiranaReviewedStreetSurfaces.test.mjs
```

The report records endpoints, label, class, game way, comparison result, source way, version, source name and surface, patch index, walk flag and material-change flag. The place report counts segment midpoints inside 500 m of 75 named OSM nodes, including the 11 municipal-unit labels. The circles overlap and do not represent administrative boundaries. Around the city node (1835254686), 2,170 of 2,900 game segments match and 730 need review. This identifies a priority for further field verification. No metric establishes current shop tenancy or exact façade appearance.

See also [street joins](tirana-arterial-joins.md), [building comparison](tirana-footprint-review.md), [party walls](tirana-party-walls.md), [street furniture](tirana-pedestrian-fixture-clearance.md), [nine-storey shopfronts](tirana-nine-storey-shopfronts.md) and [the square](tirana-square-gardens.md).
