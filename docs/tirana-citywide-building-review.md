# Whole-map Tirana building review

This is a development inventory of both city-world inputs on main commit `7630ea41cb620611ab0a7917872c28edb2ea5e8b`, not a renderer change or a claim of street-level inspection. Both variants exported 33,946 building records and 99,544 road/path fragments. The union occupies **247 active 500 × 500 m cells**, with an active cell defined as containing a map building or road input. This definition is not a boundary of where players can walk or drive.

The [Microsoft November 2026 footprint release](https://github.com/microsoft/GlobalMLBuildingFootprints), Albania tile `120233322`, covers the rectangle. Publication is not a local capture date. Of 54,879 valid source polygons within the rectangle, 29,569 approached existing buildings, 6,588 intersected mapped road/path corridors, 9,392 fell below 55 m², and 9,330 remained. **9,239** are in 232 active map cells; 91 were outside active cells. Nothing in these numbers identifies verified missing buildings: old footprints, roof appendages, and misclassification are possible. Proximity filters are for triage, not collision QA.

| Relative to map origin | Active cells | Cells with leads | Unverified leads |
| --- | ---: | ---: | ---: |
| Northwest | 70 | 68 | 2,401 |
| Northeast | 55 | 54 | 3,703 |
| Southwest | 70 | 62 | 1,096 |
| Southeast | 52 | 48 | 2,039 |

The [cell index](./tirana-citywide-building-review-index.json) is aligned to the shared map origin. Negative columns are west and negative rows are north. Use the local queue to prioritize dated imagery or licensed survey data, not to trace Street View into game assets. Before an addition, check independent evidence for the same freestanding structure, actual road/pedestrian/race clearances, floor count or height evidence, and both runtimes.

```sh
node scripts/export-tirana-building-audit-world.mjs > world.json
# With Shapely 2.x, using the independent tile recorded in the index:
python scripts/audit-tirana-citywide-building-gaps.py world.json 120233322.gz > report.json
python -m unittest discover -s test -p '*building_gap_audit_test.py'
```
