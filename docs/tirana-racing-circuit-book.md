# Tirana Racing Streets

Open `/games/kartroyale` and choose VS AI. The circuit list searches all 20 names, including the Albanian letters ë and ç when typed as e and c. Only the selected circuit is built for preview. Select weather in the garage, or use Settings for graphics, camera and sound.

## Circuit records

Each regular solo circuit has three marks. Finish the race, drive a valid lap without wall or kart contact, and win. Marks accumulate across completed races. Rain and dry asphalt have separate records. One record covers all karts on the circuit. Only local results count. Other events, online rooms and abandoned races never write marks, credits or ghosts through this feature.

The four gates record individual sector times. Green indicates a faster or equal sector and orange indicates a slower one. The signed delta is cumulative through the latest gate, relative to the fastest complete valid lap available on that surface in the current run or from an earlier finish. The results table highlights the best valid sectors of this race. Recovering invalidates a lap and leaves it visible for comparison. The final result keeps up to three laps per player.

Records are local to the device under `tirana.racing.circuits.v1`. Storage failures leave the current garage usable. Existing credits, progression, vehicle selection and online formats use their original storage. An invalid stored lap cannot supply a benchmark.

## Driving and presentation

The slipstream gauge builds most quickly in a moving kart's wake. It checks the actual road distance and elevation so adjacent roads and stationary karts cannot charge the gauge. The boost and its cooldown use the simulation clock. Rivals can follow, wait for space or move alongside. Narrow medians use a smaller physical kerb and fitted tyre barriers.

The presentation uses a new showroom, chase camera, suspension and paired tyre tracks. The chassis, driver and wheels share the kart's airborne motion. Combustion and electric sounds use different voices and the mix includes shifts, surface contact, wet tyres, slipstream and stereo passes. The shared [entrance details](tirana-street-doors.md) also appear in Tirana 27.

## Regression checks

Use `node --test --test-isolation=none test/racingCircuitBook.test.mjs test/racingDraftControl.test.mjs test/racingTouchControls.test.mjs` and `npm run test:navigation --prefix webapp -- BaseKartRoyale.launch KartDriveAudio DrivingPresentation RendererActionModes`. Check the circuit browser, a repeat finish and a change of weather. Check cancellation after a touch, pause, garage return and multiplayer re-entry. Software WebGL measurements do not represent mobile GPU performance.

## Optional personal lap ghost

Choose **VS AI** and switch **Lap ghost** on under the circuit selector. The default is off. Complete a valid lap without using recovery. On the next crossing the translucent cyan kart follows your fastest valid recorded lap. The lap timer labels the ghost target for this kart. Sector comparisons continue to use the circuit book across all karts, so those two times can differ. The race report shows whether the target improved and whether it was saved.

Recording uses the existing ordered gates and fixed simulation clock. The recorder samples at about 10 Hz, including the exact start and finish, and replays position, height and heading between samples. It keeps completed valid laps even if you subsequently leave a race. Pausing freezes playback. The ghost fades near real karts and disappears after its recorded lap time, then restarts at your next lap. It is absent from collisions, slipstream, radar, standings and highlight replays.

The opt-in preference uses `racingRoyal.lapGhost`. Personal laps use the separate local `racingRoyal.gridGhost` namespace, scoped by wet or dry road, kart, circuit geometry and handling revision. No recording goes to a server. When storage is unavailable, up to eight recent targets can stay in memory until leaving Racing. Multiplayer, special races and career do not record these ghosts. Switching the option off retains existing recordings.

Run `node --test --test-concurrency=1 test/racingLapGhost.test.mjs test/racingCompetition.test.mjs test/racingGhostHandlingRevision.test.mjs` and `npm run test:navigation --prefix webapp -- BaseKartRoyale.launch RendererActionModes --maxWorkers=1 --minWorkers=1` to verify recording, playback, visibility and session boundaries.

## Compare recorded laps

Turn on **Lap ghost** in **VS AI**. Complete at least one valid lap and open **Review lap replay** on the results screen. The initial selection compares the fastest valid lap with the ghost at the start of the race, or with the first other valid lap when there was no previous record. Even a single valid lap supports playback. Each selector can switch recordings. Choosing the other driver's lap swaps the two.

The green arrow follows the selected recording and the cyan ring follows its comparison. A white square marks the finish and three small circles mark the sector gates on a full lap. Tap **S1** through **S4** to zoom in. Each kart starts at its own crossing of that gate. Both advance by equal elapsed time and the first kart to finish waits at the exit. The signed values show the selected lap's time minus the comparison time. Drag the estimated ground speed chart to seek or play at 0.5×, 1×, 2× or 4×. Playback starts paused, pauses on focus loss and releases its animation frame when the dialog closes.

The two-dimensional map draws the actual recorded driving lines. Speed is estimated from the horizontal change in position across at most 0.2 seconds of interpolated samples. Charts use at most 1,001 points per lap. The results screen reuses local recording arrays for up to three complete valid laps plus the incoming benchmark. Only the usual personal best is persisted. Review adds no storage keys or network messages and cannot change race results, circuit marks or rewards.

The automated tests cover all three lap crossings with the six-kart simulation, exclusion of invalid laps, an unchanged prior record, clock alignment, stationary recordings, swapping, seeking, focus loss and returning to the garage.

```sh
node --test --test-isolation=none test/racingLapGhost.test.mjs test/racingCompetition.test.mjs test/racingGhostHandlingRevision.test.mjs
npm run test:navigation --prefix webapp -- BaseKartRoyale.launch RendererActionModes ReplayCurves --maxWorkers=1 --minWorkers=1
```

## Drive a recorded sector

Enable **Lap ghost** for a standard **VS AI** grid. Finish a valid lap, open **Review lap replay**, pick a recording and choose **S1** through **S4**. **Drive S2**, for example, starts at that recorded crossing on the loaded 3D circuit. With **Full** selected the button suggests the sector where the selected lap lost the most time to the comparison, defaulting to S1 if there was no loss.

Hold gas as the two lights count down. The kart starts with the recorded position and heading, speed estimated from the first two line samples and fresh boost on every retry. The weather, kart, cameras, controls, kerbs, jump ramps and boost pads stay in place. The only other driver is your non-colliding ghost. The cyan arrows trace your path, with amber arrows before drops in recorded pace. The map highlights the selected sector and the exit has a cyan arch.

The signed clock measures time relative to the recording at the same distance along the circuit. Negative is ahead. The coach estimates speed over the next 18 metres and suggests lifting when faster than that section of the recording. Speed cues are estimates from poses, not recorded pedal input. The comparison uses first arrival on the selected sector so stops and reversals do not rewind the reference. The ordered timing gate decides the result.

Recovery, retirement or timeout ends the attempt. The time limit is twice the recorded sector time plus five seconds, with a minimum of 30 seconds. Retry for a faster time, move to the next sector, or go back to the original race results. Pause also supports restart and return. Run bests only last while repeating the same sector. Practising cannot update the circuit book, saved ghosts, multiplayer, standings, credit or XP.

```sh
node --test webapp/src/games/kartroyale/sectorPractice.test.mjs
npm run test:navigation --prefix webapp -- BaseKartRoyale.launch SectorPractice --maxWorkers=1 --minWorkers=1
```

## Driver movement and rear camera

In a solo race hold **REAR** or **V** to look back over the kart's nose. Steering and the pedals still work. Release to return to the selected chase or cockpit camera. A cancelled pointer, focus loss or pause clears the view. During a qualifying **Watch finish pass** replay, **Driver cam** toggles the same angle without changing the stored camera preference.

Turi uses his original skin and five independently posed spine, neck and head joints. The pelvis stays on the cushion. Both palms follow the actual wheel and the shoes angle toward the brake and throttle pads. Helmeted racers share the same damped body response. Drivers lean into turns, brace under braking and react once to a kerb or landing. On a straight, a driver briefly glances toward a passing kart on the same road level. The look is cosmetic and never redirects the forward camera or the controls. Reduced motion keeps steering, pedal and grip contacts with the extra head and body movement disabled.

Local finish clips store a bounded series of steering, velocity, pedal and contact cues alongside the original poses. Replaying a pass no longer holds the final steering and braking pose throughout. The additional samples are held in memory only. The physics, race times, rewards and online protocol are unchanged.

```sh
npm run test:navigation --prefix webapp -- DriverDynamics TuriKartDriver RearView KartMotionFx RaceVisualMotion BaseKartRoyale.launch --maxWorkers=1 --minWorkers=1
node --test --test-concurrency=1 test/racingLocalHighlights.test.mjs
```
