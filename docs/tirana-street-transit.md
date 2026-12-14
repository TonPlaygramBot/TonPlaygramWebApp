# Street Career · city buses

Open `/games/tiranastreets?mode=ai&activity=street-career`. The Street Career fleet uses its existing 24 buses and 1,400 ordinary walkers. The two mapped opening calls currently run at **9 Katëshet** and **Pazari i Ri**. The buses already in the city keep their own clocks even if the camera is elsewhere. Reaching a stop after departure does not replay the visit.

## What to check

- The initial approaches come from the street graph. The simulation checks travel direction, free space, stop orientation and distance from each intersection before reserving space for a bus. If a site is obstructed, the ordinary fleet placement remains available.
- The driver slows in the assigned lane and respects traffic queues. The five-second dwell begins at rest. A green light above each door marks the open interval. Amber marks opening and closing. Closing begins with 0.8 simulation seconds left. On takeover, service door commands stop. The display faces both the road ahead and the pavement. Rear passengers now follow the articulated body around bends.
- Two existing civilians wait along connected walking paths set back from the shelters. They face the front door, wave once after arrival and resume walking. Later mapped approaches can invite a nearby walker on that side of the street. Losing sight, an aborted stop, a vehicle takeover, a long delay or a pedestrian emergency ends the interaction. No one is moved from the pavement into a bus.
- Names come from existing in-game stop and line data. Service after the opening calls follows ordinary simulated traffic. This does not provide a timetable or new boarding interface.

## Verification

Run from the repository root.

```sh
node --test --test-concurrency=1 test/tiranaStreetTransit.test.mjs test/tiranaStreetGreeting.test.mjs test/tiranaMappedBusDwell.test.mjs test/tiranaStreetDuty.test.mjs
```

The Career check starts a real free-roam simulation and retains the people and traffic near both calls. It observes the full approach, greeting and departure. The animation check samples the original citizen GLB and its IK layer, omitting texture decoding in Node.
