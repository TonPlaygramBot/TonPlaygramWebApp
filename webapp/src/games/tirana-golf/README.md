# Tirana Golf: shared local simulation

These three short holes are original layouts for the game near the scenery of
Farkë and Liqeni Artificial. They are not surveyed or existing courses. The scene
owns the existing Tirana map registration and common Turi/people presentation;
this directory supplies local course geometry and player-facing logic only.

- Coordinates are in meters with +Z forward, and club heading in radians. The
  scene should use `golfGroundHeight` for the turf and the shot's sample positions
  for animation, not calculate a separate visible trajectory.
- `planGolfShot` generates a frozen trace (t in seconds). `commitGolfShot` applies
  canonical validated controls against the same local revision and location
  exactly once; it does not trust a supplied rest point or score. For an Online
  authority accept only controls from the active player, derive the trace and
  round on the server, and don't trust a browser Career or round snapshot.
- `golfTouchAim` and `golfTouchPower` normalize drag controls; the UI should show
  current power percent and the recommended but changeable club. A power below
  2.5% is not a swing. Handicap, measured spin, measured course yardage, precise
  terrain contacts/vegetation, official drop-zone geometry and pro tournament
  rules are out of scope. The responsive cup capture radius is slightly assisted.
- This is simplified stroke play. Include each real hit and penalty in the
  gross card; lower totals are better. Use the previous lie plus one penalty
  stroke for both out-of-bounds and water. For water this is a permitted
  stroke-and-distance option, not a claim to implement other relief choices.
  [Rule 3.3: Stroke Play](https://www.randa.org/rog/the-rules-of-golf/rule-3),
  [Rule 18.2: Out of Bounds](https://www.randa.org/rog/the-rules-of-golf/rule-18),
  [Rule 17.1: Penalty Areas](https://www.randa.org/rog/the-rules-of-golf/rule-17).
- `totalStrokes` includes the active hole; `totalPar` is par for the selected
  course; `toPar` and `scorecard` include only completed holes. Complete relief
  with the explicit button before the next shot. Both VS AI cards play the same
  holes/surface simulation and finish before the next tee.
- Career saves exactly one first clear per mission and slot in browser storage,
  with one active run and bounded versioned records. Retrying a failed storage
  write keeps its original run ID. No account sync, cash, wallet, stakes or rewards.

Run: `node --test webapp/src/games/tirana-golf/golfCore.test.mjs`.
