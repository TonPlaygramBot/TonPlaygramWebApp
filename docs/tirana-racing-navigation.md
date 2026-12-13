# Tirana Racing Streets driving cues

The active racing route is `/games/kartroyale`. The racing HUD uses the existing physics frame, which the renderer publishes approximately every 90 milliseconds.

- The circuit map preserves every mapped vertex, shows the next timing gate in gold and draws the driver’s heading above rival karts. The static outline is memoized per course.
- The guidance panel shows the distance along the road to the next bend, timing split or finish. It combines consecutive heading changes, so a tight turnaround keeps the correct direction across ±180°. A **Lift** suggestion uses the existing arcade braking envelope. It has no effect on steering or throttle.
- Wrong-way feedback compares travel against the route on both sides of the projection. Drifting and airborne karts suppress this warning. In point-to-point sprints the arrow and distance indicate direct bearing and distance to the required gate. Both choices remain available at a fork.
- Click **Recover** or press **T**. One activation survives a short tap between simulation steps, leaves other held controls intact and enters one online input packet. A countdown reflects the existing three-second simulation cooldown. Recovery invalidates the current timed lap. Pausing or changing sessions clears pending inputs.

This change leaves physics, lap gates, save data, the city and the server protocol unchanged. The driving cues use the existing HUD and require no new 3D objects or downloaded assets.

Run `node --test test/racingNavigation.test.mjs` to sample the live catalogue every four metres and to test turn signs, sector order, timing and mode boundaries. Run `npm run test:navigation --prefix webapp -- RendererActionModes BaseKartRoyale.launch KartControls --maxWorkers=1` for input dispatch, visible controls and lifecycle regressions.
