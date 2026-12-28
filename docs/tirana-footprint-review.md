# Tirana building outlines, 12 December 2026 source comparison

The two street worlds use eight revised central outlines. The streamed neighbourhood layer and its collision geometry share another 107. Racing inherits the same geometry through its world re-export. All 115 retain their original ID, position in the building list, vertical dimensions and original tags. The update adds no structures, roads, inferred floors or invented façades. The map still contains 34,061 building records per world.

The comparison uses the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html), timestamp 2026-12-12T21:21:21Z, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. OSM versions identify the ways. Movement of member nodes does not always bump a way version, so the extract date and hash also matter. Neither a geometric match nor a newer edit certifies current building appearance from the street.

## Apartment follow-up on 27 December 2026

A later pass reviewed 16 same-ID discrepancies using the [27 December
Geofabrik Albania snapshot](https://download.geofabrik.de/europe/albania/albania-261227.osm.pbf)
with SHA-256 `7a5d605b8bd08725b9521f9ae2ab5a2a3fb48a89a16db1dd7c1a085f34076d4f`.
Two replacements bring the catalogue to 117 outlines, eight central and
109 regional. The citywide comparison below describes the earlier snapshot.

* [Grigor Heba, way 533358711 v2](https://www.openstreetmap.org/way/533358711/history/2)
  reshapes the west corner. The 6.31 m² symmetric difference is clear of the
  entrance and grilles on edge 12, whose endpoints and direction stay fixed.
  Both sources record six levels.
* [Komuna e Parisit, way 1184098659 v8](https://www.openstreetmap.org/way/1184098659/history/8)
  changes the six-vertex return to nine vertices, with 112.47 m² symmetric
  difference. The new tag is apartments. The render layer removes construction
  formwork while preserving archived tags and the unknown-height placeholder.

The other 14 retain their archived rings. These include the Esseal shop
wall in [Laprakë](tirana-corridor-fronts.md) and the Delvina apartment
block intersecting the mapped street surface. No extra buildings were added.

## Results

| Comparison against assembled OSM components | [Previous review](tirana-central-relations.md) | After review |
| --- | ---: | ---: |
| Same ID and exact rings | 33,505 | 33,620 |
| Same ID, equivalent at centimetre precision | Counted as changed | 22 |
| Same ID, differing rings still held for review | 343 | 206 |
| Different ID, overlap greater than 0.05 m² | 160 | 151 |
| Different ID, below that threshold or separate | 110 | 119 |
| Total components | 34,118 | 34,118 |
| Outstanding reviews | 613 | 476 |

A source component is one outer ring and its holes. Components are compared only if the complete outer ring is inside the playable cut. The 22 precision-only records retain their full coordinates in the game. The audit compares them separately because the offline exporter rounds projected coordinates to centimetres. Reversing a ring or changing its initial vertex preserves the same outline. Reordering arbitrary vertices does not.

The centre includes these replacements.

| OSM way | Street where tagged | Previous vertices | Revised vertices |
| --- | --- | ---: | ---: |
| [369730249](https://www.openstreetmap.org/way/369730249/history/7) | No street tag | 4 | 6 |
| [397522195](https://www.openstreetmap.org/way/397522195/history/6) | No street tag | 4 | 6 |
| [519143463](https://www.openstreetmap.org/way/519143463/history/2) | Kont Urani | 8 | 8 |
| [551279504](https://www.openstreetmap.org/way/551279504/history/7) | Nasi Pavllo | 8 | 4 |
| [568911997](https://www.openstreetmap.org/way/568911997/history/4) | Themistokli Gërmenji | 10 | 8 |
| [576999927](https://www.openstreetmap.org/way/576999927/history/6) | Dervish Hima | 17 | 16 |
| [909192284](https://www.openstreetmap.org/way/909192284/history/5) | No street tag | 4 | 5 |
| [1210631465](https://www.openstreetmap.org/way/1210631465/history/1) | No street tag | 4 | 4 |

## Follow-up review of thirteen shells

The first review replaced 102 outlines. A second pass resolved thirteen more of the same-ID discrepancies, covering approximately 655 m² of changed ground area when summed as the symmetric difference of each pair. That is the area in either outline but outside their shared area. It does not measure newly built floor area.

* The original and revised OSM name, 21 levels and 75 m height agree at Tirana Vertical Forest. The revised outline replaces a four-sided approximation with the five mapped points. At [Siri](https://www.openstreetmap.org/way/474595616/history/8), the two name records match and the new outline resolves the northern corner. Its height is still a placeholder.
* Six tenant positions on four buildings retain their complete supporting wall segments, in the same direction. They include the host of Teatri Metropol and buildings on [Medar Shtylla](https://www.openstreetmap.org/way/534559998/history/1), at [Dea](https://www.openstreetmap.org/way/824830862/history/2) and on [Hysni Gërbolli](https://www.openstreetmap.org/way/1227695392/history/8). The review checks the original and revised outlines for any changed wall within the fascia half-width plus one metre of its centre. There are no changes to the shop placements.
* The hospital outline [1461531485](https://www.openstreetmap.org/way/1461531485/history/2) keeps its existing classification. Six work sites match the active construction registry and the recent OSM extract. These are [1222816987](https://www.openstreetmap.org/way/1222816987/history/6), [1348780535](https://www.openstreetmap.org/way/1348780535/history/2), [1482331510](https://www.openstreetmap.org/way/1482331510/history/2), [1484758309](https://www.openstreetmap.org/way/1484758309/history/2), [1549379005](https://www.openstreetmap.org/way/1549379005/history/2) and [1551634603](https://www.openstreetmap.org/way/1551634603/history/2). No completion dates or finished heights were inferred.

## Selection and exclusions

The offline comparison starts from the archived polygons. A candidate requires the same ID, an unchanged source height and floor count, a single ground outline, at least 10 m² and common area covering at least 60% of the larger footprint. These are conservative review thresholds. All approved vertices come from the source, with winding and initial vertex adjusted where possible for compatibility. In 29 cases the archived construction tag differs from OSM and the game's independently reviewed construction status already reflects the new category. The geometry update preserves that existing classification path.

Checks exclude dedicated hosts, anchored entrances, residential yards and street furniture, and intersecting surfaces, roads, footpaths, race ribbons, fences or neighbouring buildings. Where two adjacent polygons change together the final pair must clear each other. A rejected neighbour disqualifies a dependent replacement. One sign host at [Olia Residence](https://www.openstreetmap.org/way/1174102242/history/3) changes on the opposite side of the building. The complete edge supporting its fascia stays fixed and the mapped tenant remains inside both outlines. In the game, each replacement also checks every vertex of its original outer ring before substituting geometry, so a future map refresh cannot silently inherit an old edit.

The residential yard generator was rerun against the updated shells. It kept all existing plot identities, moved two street-facing spans and added two procedural plots on ways 1307739956 and 1345208440. The resulting 5,736 yards are game scenery. Their boundaries are not cadastral records.

The 206 held outlines break down into 81 reserved hosts, named buildings or special cases, 46 road conflicts, 39 extent or area checks, 22 yard hosts, four other types, eight tag conflicts, five neighbouring-building conflicts and one courtyard case. The first exclusion determines the count.

Nine previously overlapping candidates now clear the corrected polygons. The second pass accounts for [1568496686](https://www.openstreetmap.org/way/1568496686) and [1568500644](https://www.openstreetmap.org/way/1568500644). None has numeric floor or height data. Across the 270 candidates with unmatched IDs, 141 are building parts, 122 lack numeric vertical data, six require comparison with separately modelled landmarks, and one is the [previously withheld shop](tirana-citywide-current-osm-crosscheck.md). These are review leads. The count cannot estimate real-world missing buildings or reveal sites absent from OSM itself.

## Reproduction

Normal builds read the checked-in records and need no network or pyosmium. For an independent replay of the current catalogue, start with the 12 December snapshot. Replace only the 16 reviewed candidates from 27 December. Run from the repository root.

```sh
python3 webapp/scripts/tirana/extractBuildingAreas.py albania-261212.osm.pbf > /tmp/base.json
python3 webapp/scripts/tirana/extractBuildingAreas.py albania-261227.osm.pbf > /tmp/apartments.json
python3 - <<'PYTHON' > /tmp/areas.json
import json, sys
base = json.load(open('/tmp/base.json'))
recent = json.load(open('/tmp/apartments.json'))
ids = ['1184098659', '1184099774', '1184099778', '1184106047', '1222377840',
       '1315429110', '1483951948', '402718225', '532896488', '533348422',
       '533348426', '533348427', '533358711', '537647991', '56015546', '812875306']
base.update({key: recent[key] for key in ids})
json.dump(base, sys.stdout)
PYTHON
node webapp/scripts/tirana/reviewFootprints.mjs /tmp/areas.json > /tmp/review.json
node webapp/scripts/tirana/auditBuildingAreas.mjs /tmp/areas.json > /tmp/queue.json
node webapp/scripts/compile-tirana-residential-yards.mjs /tmp/yard-review.mjs
cmp /tmp/yard-review.mjs webapp/src/games/tirana-environment/residentialYardData.mjs
node --test --test-isolation=none --test-concurrency=1 test/tiranaReviewedFootprints.test.mjs test/tiranaNeighbourhood.test.mjs test/tiranaCentralRelations.test.mjs test/tiranaUrbanWorld.test.mjs test/tiranaReviewedBuildingHeights.test.mjs
```

The review command checks the selected geometry against the committed records by default. Its `--write` option regenerates the data file for explicit review. Inspect that diff and rerun the checks before adopting another extract. The tests cover malformed replacements, source precision, single ownership in both collision sets, Three.js triangulation, surface masks and the twenty urban race circuits.
