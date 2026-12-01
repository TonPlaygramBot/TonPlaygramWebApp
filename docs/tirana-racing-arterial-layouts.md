# Tirana Racing Streets: arterial circuits

The twenty existing race slots keep their stable IDs, ordering and cup aliases, but each has a new closed route. New names identify the major roads players actually drive. This is a closed kart event, not a legal driving itinerary. It may use opposing carriageways in the game's closed-event configuration. Every source segment comes from the repository's pinned Tirana OpenStreetMap extract; the surrounding city, intersections, lanes and access geometry are unchanged. © OpenStreetMap contributors, ODbL 1.0.

## Authoring and checks

- `node scripts/build-racing-urban-routes.mjs` expands connected road faces, removes shared interior edges and validates a simple boundary. The checked-in fingerprints make missing or changed streets fail loudly rather than producing a substitute course.
- At least 75% of each lap is on a named arterial or trunk/primary/secondary road, and each has at least 240 m on one named arterial. Connectors generally carry much less of the lap than before. Neither a pedestrian-only segment nor a tunnel is used.
- Game-width model: 5.74–8.84 m minimum per lap, 5.89–9.30 m at the straight starting grids. Most expansion carriageways are modeled at 6.2 m even where real-world lane tags suggest more; these are game measurements, not surveyed carriageway dimensions.
- Relative to v1, distance-weighted main-road coverage rises from 67.3% to 97.1%. The average of each circuit's minimum usable width rises from 5.83 m to 6.18 m. Two loops now have at least 6 m everywhere, up from zero. Every pair of playable layouts shares less than 62% of the shorter course.
- `node --test test/racingUrbanRoutes.test.mjs` checks source edges and identities, simple routes, mapped asphalt edges, building clearance, non-overlapping twelve-kart grids, three-lap solo AI completion and twelve-racer pack completion on all twenty layouts.

The map revision changes to `tirana-urban-routes-v2`. Existing best-lap ghosts keep their old geometry-keyed storage; they do not become ghost opponents on different roads. Actual steering feel and visuals on phones remain to be tested.
