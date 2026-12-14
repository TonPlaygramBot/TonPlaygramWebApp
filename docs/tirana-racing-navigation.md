# Tirana Racing Streets driving cues

The active racing route is `/games/kartroyale`. The racing HUD uses the existing physics frame, which the renderer publishes approximately every 90 milliseconds.

- The circuit map preserves every mapped vertex, shows the next timing gate in gold and draws the driver’s heading above rival karts. The static outline is memoized per course.
- The guidance panel shows the distance along the road to the next bend, timing split or finish. It combines consecutive heading changes, so a tight turnaround keeps the correct direction across ±180°. A **Lift** suggestion uses the existing arcade braking envelope. It has no effect on steering or throttle.
- Wrong-way feedback compares travel against the route on both sides of the projection. Drifting and airborne karts suppress this warning. In point-to-point sprints the arrow and distance indicate direct bearing and distance to the required gate. Both choices remain available at a fork.
- Click **Recover** or press **T**. One activation survives a short tap between simulation steps, leaves other held controls intact and enters one online input packet. A countdown reflects the existing three-second simulation cooldown. Recovery invalidates the current timed lap. Pausing or changing sessions clears pending inputs.

This change leaves physics, lap gates, save data, the city and the server protocol unchanged. The driving cues use the existing HUD and require no new 3D objects or downloaded assets.

Run `node --test test/racingNavigation.test.mjs` to sample the live catalogue every four metres and to test turn signs, sector order, timing and mode boundaries. Run `npm run test:navigation --prefix webapp -- RendererActionModes BaseKartRoyale.launch KartControls --maxWorkers=1` for input dispatch, visible controls and lifecycle regressions.

## Live pace in regular VS AI races

The meter compares the driver's elapsed time with the time the reference lap first reached the same distance along the course. Green negative seconds mean time gained. Orange positive seconds mean time lost. **PB** identifies the saved personal best for this course and road condition. **Lap 1** or **Lap 2** identifies a faster valid lap from the current race. Each completed sector in the strip shows its own gain or loss, while the meter shows the gap since the lap started.

The local renderer samples the simulation's existing continuous progress at each fixed step. It records the first crossing of each mark, roughly five metres apart, with at most 640 integer millisecond stamps per lap. The HUD still updates at its usual rate. Backtracking cannot replace earlier marks. Recovery cancels the trace for that lap. Old records and incompatible or damaged traces fall back to checkpoint timing until a new best is recorded.

Only a complete regular local race can save a new trace, using the existing wet or dry circuit record. No inputs, kart positions or online data are stored. The results panel compares the fastest legal lap with the previous personal best, or with the second fastest legal lap on a first visit. It highlights the largest sector loss. A single valid lap without an earlier reference shows the regular timing table alone.

Run `node --test --test-isolation=none test/racingCircuitBook.test.mjs test/racingCircuitPace.test.mjs` for timing, previous records, storage compatibility and invalid laps.

## Optional 3D racing line

In the regular local VS AI garage, choose **Off**, **Corners** (default) or **Full**. The same control is available in the pause menu. The setting is stored locally in `racingRoyal.drivingLine` and remains usable for the session if storage is unavailable. Personal records, ghosts, results and race physics are unchanged.

Cyan chevrons suggest a line. Yellow means lift and double red means brake. The panel names the nearest action. This is guidance only. Rivals and changing traffic still require the driver's attention. The course profile follows the circuit's signed turns, variable road widths and existing braking model. It uses the same pace rules in cosmetic rain. The AI speed cap is excluded from both the line and the panel so a boost on an open straight cannot generate a false lift warning.

A cached plan per track uses world-space samples at about 4.25 m intervals. One instanced mesh displays up to 24 stations and hides markers over start checks, pads, humps and jumps. The final straight ignores corners after the finish. Reverse, rear view, off-course recovery, replays, online races, sector practice, other formats and free driving do not use this line.

Run these checks from the repository root.

```sh
node --test webapp/src/games/kartroyale/drivingLine.test.mjs test/racingNavigation.test.mjs test/racingRacecraftTactics.test.mjs
npm run test:navigation --prefix webapp -- BaseKartRoyale.launch RendererActionModes --maxWorkers=1 --minWorkers=1
```
