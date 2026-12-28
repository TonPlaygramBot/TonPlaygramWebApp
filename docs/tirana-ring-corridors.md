# Unaza, Laprakë and Sauk

The shared street renderer and Racing free roam read the same local coordinates.
Source data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0, [Geofabrik Albania, 26 December 2026](https://download.geofabrik.de/europe/albania/albania-261226.osm.pbf).
No new imagery or remote runtime service is required. The concrete uses the existing
rough_concrete maps. The blue sign faces are drawn once into one atlas on demand.

## What is known

The 59 signs include seven named junctions, nine ramp directions and 43 through
directions. Each row ends with its directed road way ID. The first field refers
to the source junction node or road way. Directions use up to two destinations.
The sign design, arrows, mounting height, exact siting and typography are game
interpretations. For example, the [Kamëz link](https://www.openstreetmap.org/way/37232014)
carries Kamëz and Shkodër. The [Sauk exit](https://www.openstreetmap.org/node/3234486924)
and the [Komuna e Parisit exit](https://www.openstreetmap.org/node/5418540068) use
the names of their junctions. These are guidance cues, not a surveyed sign inventory.

Of 5,348 precast sections, 574 follow clipped, tagged barrier lines (2.11 km).
The remaining 4,774 (15.84 km) are inferred scenery between opposing one-way
carriageways on divided roads. A nonzero second ID identifies the opposite way.
The fit requires matching names, highway classes and levels, an open central gap,
and a near-opposite direction. It rejects tunnels, bridges, isolated inferred
blocks and conflicts with existing roads, paths, guardrails and building outlines.
The generator retains both way IDs so individual estimates can be replaced.
Untyped road widths and individual joints are approximate.

Bridge segments tagged sidewalk=no now have a flush asphalt shoulder, with
concrete toes and steel beams limited to accepted rail bays. The elevated and
lower routes still share the existing driving surface. Independent stacked
driveable levels, complete turn routing and traffic surveys remain open work.
The ordinary curb remains walkable. A local impact mark on glass leaves the
building solid. See also [lake](tirana-lake-park.md) and
[building evidence](tirana-corridor-fronts.md).

## Reproduction

Use Node 24, Python 3, osmium 4.4 and shapely 2.2. The offline fit checks
the input digest. Regenerate to a temporary file and compare before replacing.

```sh
python3 webapp/scripts/fit-tirana-ring.py albania-261226.osm.pbf /tmp/ringRoadData.mjs
cmp /tmp/ringRoadData.mjs webapp/src/games/tirana-environment/ringRoadData.mjs
node --test test/tiranaRingCorridors.test.mjs webapp/src/games/tiranastreets-november/shared/citySpawn.test.mjs
npm run test:navigation --prefix webapp -- RingRoadLayer pedestrianCoat reviewedBridgePaving
```

The local streaming radii are 140 m and 256 m. The near field uses at most
three additional instanced draws for median sections, sign backs and faces.
The free-roam contact index retains the placements outside the render radius.
Circuit exclusion is still owned by the racing renderer. Patrol start selection
checks both officers' route and traffic officers try alternate clear corners.
