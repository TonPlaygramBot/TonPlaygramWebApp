# Tirana sidewalk finishes

Tirana 27 and Tirana Racing Streets both use `UrbanRoadCells`. Its nearby pavement pass follows the street axis, with pale bevelled kerbstones and a dark border of small setts. A separate amber studded strip marks the upper end of three flights that carry both an incline direction and a positive tactile paving tag.

The current map has 32,806 eligible street records and three eligible stair records before pavement clipping. Their combined coverage includes 1,245 distinct nonempty street names. The records are split across 3,155 starts within 1 km of the game origin, 19,325 from 1 to 3 km and 10,329 beyond. The counts describe source segments. Intersecting roads and waterways can trim a strip or remove it entirely.

The selector uses existing named central strips and tagged hard-surfaced streets. It respects side-specific sidewalk exclusions in the direction of each source way. It skips elevated decks, private access, service roads, loose surfaces and separate paths. The stair ways are 1528849554, 1528849555 and 1528849556. Source data © OpenStreetMap contributors under the [existing ODbL attribution](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). Colours, joint spacing, kerb styles and the placement of the tactile band within the flight are authored visual approximations.

The detail reuses the pavement texture set, UVs, material bytes and current mesh batches. Narrow seams and relief fade with pixel footprint. [Raised sidewalks](tirana-raised-sidewalks.md) now supply the local top heights, ramps and curb faces. Collision bounds, lane markings and driving rules remain unchanged.

Run `node --test test/tiranaPavementFinish.test.mjs` to check source coverage, exclusions, reversed ways, texture continuity and tactile placement. Inspect the near pavement along Bulevardi Dëshmorët e Kombit and Rruga Todi Shkurti once the sidewalk stream loads.
