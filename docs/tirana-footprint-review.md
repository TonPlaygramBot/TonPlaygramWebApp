# Tirana building outlines, 12 December 2026 source comparison

The two street worlds use six revised central outlines. The streamed neighbourhood layer and its collision geometry share another 96. Racing inherits the same geometry through its world re-export. All 102 retain their original ID, position in the building list, vertical dimensions and original tags. The update adds no structures, roads, inferred floors or invented façades. The map still contains 34,061 building records per world.

The comparison uses the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html), timestamp 2026-12-12T21:21:21Z, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. OSM versions identify the ways. Movement of member nodes does not always bump a way version, so the extract date and hash also matter. Neither a geometric match nor a newer edit certifies current building appearance from the street.

## Results

| Comparison against assembled OSM components | [Previous review](tirana-central-relations.md) | After review |
| --- | ---: | ---: |
| Same ID and exact rings | 33,505 | 33,607 |
| Same ID, equivalent at centimetre precision | Counted as changed | 22 |
| Same ID, differing rings still held for review | 343 | 219 |
| Different ID, overlap greater than 0.05 m² | 160 | 153 |
| Different ID, below that threshold or separate | 110 | 117 |
| Total components | 34,118 | 34,118 |
| Outstanding reviews | 613 | 489 |

A source component is one outer ring and its holes. Components are compared only if the complete outer ring is inside the playable cut. The 22 precision-only records retain their full coordinates in the game. The audit compares them separately because the offline exporter rounds projected coordinates to centimetres. Reversing a ring or changing its initial vertex preserves the same outline. Reordering arbitrary vertices does not.

The centre includes these replacements.

| OSM way | Street where tagged | Previous vertices | Revised vertices |
| --- | --- | ---: | ---: |
| [397522195](https://www.openstreetmap.org/way/397522195/history/6) | No street tag | 4 | 6 |
| [519143463](https://www.openstreetmap.org/way/519143463/history/2) | Kont Urani | 8 | 8 |
| [551279504](https://www.openstreetmap.org/way/551279504/history/7) | Nasi Pavllo | 8 | 4 |
| [568911997](https://www.openstreetmap.org/way/568911997/history/4) | Themistokli Gërmenji | 10 | 8 |
| [576999927](https://www.openstreetmap.org/way/576999927/history/6) | Dervish Hima | 17 | 16 |
| [1210631465](https://www.openstreetmap.org/way/1210631465/history/1) | No street tag | 4 | 4 |

## Selection and exclusions

The offline comparison starts from the archived polygons. A candidate requires the same ID, an unchanged source height and floor count, a single ground outline, at least 10 m² and common area covering at least 60% of the larger footprint. These are conservative review thresholds. All approved vertices come from the source, with winding and initial vertex adjusted where possible for compatibility. In 29 cases the archived construction tag differs from OSM and the game's independently reviewed construction status already reflects the new category. The geometry update preserves that existing classification path.

Checks exclude dedicated hosts, anchored entrances, residential yards and street furniture, and intersecting surfaces, roads, footpaths, race ribbons, fences or neighbouring buildings. Where two adjacent polygons change together the final pair must clear each other. A rejected neighbour disqualifies a dependent replacement. One sign host at [Olia Residence](https://www.openstreetmap.org/way/1174102242/history/3) changes on the opposite side of the building. The complete edge supporting its fascia stays fixed and the mapped tenant remains inside both outlines. In the game, each replacement also checks every vertex of its original outer ring before substituting geometry, so a future map refresh cannot silently inherit an old edit.

The residential yard generator was rerun against the updated shells. It kept all existing plot identities, moved two street-facing spans and added two procedural plots on ways 1307739956 and 1345208440. The resulting 5,736 yards are game scenery. Their boundaries are not cadastral records.

The 219 held outlines break down into 87 reserved hosts, named buildings or special cases, 43 road conflicts, 39 extent or area checks, 22 yard hosts, 17 other types, six tag conflicts, four neighbouring-building conflicts and one courtyard case. The first exclusion determines the count.

Seven previously overlapping candidates now clear the corrected polygons. None has numeric floor or height data. Across the 270 candidates with unmatched IDs, 141 are building parts, 122 lack numeric vertical data, six require comparison with separately modelled landmarks, and one is the [previously withheld shop](tirana-citywide-current-osm-crosscheck.md). These are review leads. The count cannot estimate real-world missing buildings or reveal sites absent from OSM itself.

## Reproduction

Normal builds read the checked-in records and need no network or pyosmium. For a full independent replay, use the matching source extract and run from the repository root.

```sh
python3 webapp/scripts/tirana/extractBuildingAreas.py albania.osm.pbf > /tmp/areas.json
node webapp/scripts/tirana/reviewFootprints.mjs /tmp/areas.json > /tmp/review.json
node webapp/scripts/tirana/auditBuildingAreas.mjs /tmp/areas.json > /tmp/queue.json
node webapp/scripts/compile-tirana-residential-yards.mjs /tmp/yard-review.mjs
cmp /tmp/yard-review.mjs webapp/src/games/tirana-environment/residentialYardData.mjs
node --test --test-isolation=none --test-concurrency=1 test/tiranaReviewedFootprints.test.mjs test/tiranaNeighbourhood.test.mjs test/tiranaCentralRelations.test.mjs test/tiranaUrbanWorld.test.mjs test/tiranaReviewedBuildingHeights.test.mjs
```

The review command checks the selected geometry against the committed records by default. Its `--write` option regenerates the data file for explicit review. Inspect that diff and rerun the checks before adopting another extract. The tests cover malformed replacements, source precision, single ownership in both collision sets, Three.js triangulation, surface masks and the twenty urban race circuits.
