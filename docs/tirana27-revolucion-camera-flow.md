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
