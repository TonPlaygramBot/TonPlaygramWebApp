# Tirana 27 · Low-rise terrace access

Career and Battle Royale use the same five new external stairways. They are original game structures fitted to the existing shells. The street map supplies the footprints and floor counts. No source establishes the real-world presence or alignment of these stairs. A level terrace describes the playable mesh only.

| Street | OSM way | Levels | Game stair |
| --- | --- | ---: | --- |
| Mihal Grameno | [548698877](https://www.openstreetmap.org/way/548698877) | 1 | Side flight with landing turn |
| Todi Shkurti | [548698890](https://www.openstreetmap.org/way/548698890) | 1 | Straight |
| Skënder Luarasi | [534563171](https://www.openstreetmap.org/way/534563171) | 1 | Side flight with landing turn |
| Pjetër Budi | [548722288](https://www.openstreetmap.org/way/548722288) | 2 | Straight |
| Grigor Heba | [533358715](https://www.openstreetmap.org/way/533358715) | 2 | Side flight with landing turn |

These are the source names on the loaded city buildings, cross-checked against the repository's September 2026 urban archive for residential use and floor count. Geography © [OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). No street imagery or apartment interiors are included.

## Play and visibility

Walk into the open lower end, continue along the treads and turn toward the roof where there is a side landing. Descend along the same path. Treads and the two handrails share the collision dimensions used for the rendered steps. The same world capsule handles walking, including on the final approach and return. Each accepted flight must pass the round trip in a temporary collision overlay before indexing.

The five houses are beyond the central Battle Royale drop ellipse. In the local loadout, choose **Drop area** and a street. Leave the pin untouched for automatic release and glide to the open foot of the stair. Turn or dive to take manual control. Selecting a different point uses the same support, corridor and release checks. Central Tirana remains the default. Career free roam also has the five stairways. The Battle Royale world retains its 75 earlier routes and allows the same additional five, with the existing 80-route budget. The offset flights preserve the aircraft radius and duration. The ring still starts at touchdown. An unsupported floor count or a pitched house cap prevents a new route. The one-storey fallback for unknown building heights never qualifies.

Stair meshes are prepared within 165 game metres of the player. At most two distant batches are added in one frame. Immediately nearby stairs take priority. Batches stay cached until 205 metres, then release their geometry. Collisions stay active at every distance.

## Checks

Run from the repository root.

```sh
node --test --test-isolation=none --test-concurrency=1 webapp/src/games/tiranastreets-november/street-career/royaleRoofStairs.test.mjs test/tiranaRoyaleExteriorRoofAccess.test.mjs test/tirana27-royale-duo-stairs.test.mjs test/tirana27-royale-roof-recovery.test.mjs
npm run test:navigation --prefix webapp -- RoofStairVisuals.navigation
```
