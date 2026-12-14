# Revolucion camera and pedestrian flow

## Camera

Free Protest used to shorten the shoulder offset on every arena boundary. Standing near the back edge could reduce the offset to zero while the game still drew Turi's head. The follow and orbit cameras now share one final placement pass in the local street frame. It runs after the view offsets and before the district transform.

- The pass ignores invisible simulation bounds and tests the full segment against physical props and vehicles. In open streets it also queries the existing footprint grid for building edges. Water and road edges remain transparent to the camera.
- A solid obstruction shortens the reach immediately and raises the camera to maintain 2.45 units of separation from the head anchor. The reach eases back as the obstruction clears. Reduced motion skips that easing.
- The shoulder focus stays on the existing sight line. The walking camera maintains its heading, including with the rear view selected. First person, overview, spectator and gallery views clear the previous reach.
- The camera does not create the street network or mutate the route. Building checks use horizontal outlines. Decorative meshes without colliders, individual windows, overhangs and detailed roof profiles are outside this check.

## Pedestrian movement

In Free Protest each walker has one short-lived passing decision. Officers and marchers sample the existing spatial grid before movement on staggered sixth ticks. They check sight lines and elevation, estimate closest approach within 0.83 seconds, choose a clear side for an oncoming peer, brake behind a queue and resolve crossing priority by stable identity. Nearby peers allow extra room for someone stumbling or receiving help. A blocked path, disappearance or a task taking priority ends the decision.

The decision modifies desired velocity before the existing steering and collision step. It leaves route ownership and aid assignments intact. Near rigs glance, nod and rotate their shoulders over the walking clip. Distant actors use their existing instance transform. Reduced motion suppresses the extra poses. No new models, render passes, timers or saved progress fields are needed.

## Verification

Run the focused deterministic and rig tests from the repository root.

```sh
node --test --test-concurrency=1 test/tirana27-revolucion-camera-boom.test.mjs test/tirana27-revolucion-passing.test.mjs test/tirana27-revolucion-dynamic-cast.test.mjs
```

For a visual check, back up to the edge of a gathering in shoulder view, rotate and change zoom, then walk alongside a building and turn away. Verify the head never fills the view, the camera clears the wall and the reach recovers. Switch to first person and back. Watch two approaching walkers, a queue and a companion recovering from a stumble, then repeat with reduced motion.

## Walking between gatherings

The city tour owns one camera for the duration of the walk. Joining a gathering replaces district data while retaining the input target. This keeps an active drag or two-finger pinch alive across a change of axes. A deliberate switch of camera mode still releases the gesture. The walking HUD updates on the crossing frame.

The renderer tracks the outgoing composition relative to Turi and the camera's heading. A change between street and gathering views blends the framing difference over 320 ms on the simulation clock. The current yaw, position and focus point remain live. Camera clearance runs after blending, so physical obstructions take priority. Manual view changes, vehicle travel, the photo lens and reduced motion skip the transition.

Turi's displayed heading changes coordinates once on district entry. The animation samples horizontal displacement in city space to estimate the real gait, allowing the stride to settle when a wall prevents motion. A short spine and neck turn follows changes of running direction. Upper body reactions, the seated pose and first person retain the existing rig poses. The animation sample does not affect movement speed, stamina, camera input or saved data.

To verify this handoff, walk out while dragging the view and return without lifting the fingers. Try pinching across the automatic entry. Facing should remain stable while entering the next district at an angle. Try a sprint against a closed edge and then a running turn. A pause freezes the frame and releases active touches.

```sh
node --test --test-isolation=none test/tirana27-revolucion-{city-continuity,camera-boom,session-camera,city-tour,city-ride,reportage,street-kit}.test.mjs
npm run test:navigation --prefix webapp -- Revolucion.navigation SessionLook.navigation --maxWorkers=1 --minWorkers=1
```
