# Tirana · sidewalk overlap review

## What overlapped

The near renderer in Tirana 27 and Racing generated both sidewalk edges for
each road, then cut the channel and the carriageway out of those strips. A
corner, duplicate segment, narrow median or mapped footpath could still draw
several top faces in the same place. Those faces also extended through the
solid parts of buildings. A separate frontage layer drew three metres of
paving both outside and inside the walls of large buildings, only one
millimetre below the low pavement layer.

## Shared placement

The existing 240 m cells keep their road and water exclusions. A 32 m
spatial index selects nearby ground footprints. Polygon subtraction respects
courtyard holes, concave recesses and elevated parts. Where strips meet, the
raised sidewalk keeps its bevel and crossing slope, followed by explicit
paths and then low shoulders. Equal surfaces use the same map order in each
cell. The shader, close-up height sampler and curb geometry all consume the
same trimmed top faces. Explicit paths may still pass through buildings,
for example at covered passages. Their source alignments are unchanged.

The 160 m large-building frontage cells now include neighbouring footprints
and cut at shared boundaries. They extend outwards only. They reserve the
road and pavement strips, shop thresholds, other fronts and ground outlines
before creating any geometry. A cancellable work queue limits generation
during a frame. The partition leaves buildings, road lanes, route graphs and
player collisions alone. It does not infer a new width from a building's name.

## Measured effect

The audit checked 582,784 input polygons across 993 cells with the new
building relations present. It found cuts larger than 0.01 m² on at least
one polygon in 858 cells for solid footprints and 991 cells for repeat
coverage. These sets overlap. The measured areas in square metres include
smaller cuts too.

| Near surface | Input | Under buildings | Already covered | Retained |
| --- | ---: | ---: | ---: | ---: |
| Raised sidewalks | 1,919,427.96 | 110,379.52 | 59,525.53 | 1,749,522.92 |
| Mapped walking strips | 810,039.17 | exempt | 104,566.37 | 705,472.81 |
| Low road shoulders | 2,175,088.26 | 106,516.37 | 179,690.80 | 1,888,881.10 |

Splitting around outlines produced 616,656 smaller output polygons.
Reapplying the two masks to these outputs removed 0 m². The second pass
uses the same geometric tests and tolerances as the first pass.

## Reproduce

From the webapp directory, run these checks with the repository dependencies.

```sh
./node_modules/.bin/vite-node scripts/tirana/auditPavingCoverage.ts
./node_modules/.bin/vitest run pavingPartition.navigation.test.ts sidewalkLevels.test.ts GroundCover.navigation.test.ts --no-isolate --minWorkers=1 --maxWorkers=1
```

The audit counts horizontal polygon area after the existing road and channel
cuts. It first removes the intersection of generated strips with solid walls,
then repeated area between remaining strips. Counts refer to rendering
fragments and include multiple donors at the same location. They do not
measure the unique area of Tirana's real sidewalks. A second pass checks the
output polygons against the same exclusions before triangulation. It does
not cover the separate building aprons, street props, the far district mesh,
traffic lanes, browser pixels, shader displacement or actual walking routes.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0, through the project's existing map exports. These checks establish
internal alignment. They cannot confirm the physical paving or surface
appearance of individual streets without street-level evidence.
