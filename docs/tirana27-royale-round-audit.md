# Tirana 27 — local Battle Royale round audit

Tested baseline: 55b58bf (#26547), layered on public 899a41c. Nothing in this change touches Career, online mode, Racing, the city art or camera.

| Phase | Verified baseline | This update / next priority |
|---|---|---|
| Queue and setup | The lobby routes to existing Solo/Duo 3D; custom virtual loadout works. Initial boot assembles the world and prepares the selected avatar and held item before Start. | Keep the layout. Profile time-to-Start on a cold phone before changing LOD or loading policies. |
| Flight and landing | Headless real-map traversal exercises the flight, manual/timed release, eligible rooftop choice and collision capsule landing. | Keep the flight and artwork already on the base. Check signposted rooftop access in a full-rendered session. |
| Start and midgame | Rivals spread, first engage each other early, respect occlusion, and the supply windows are bounded. | Display time until closure and the destination ring. Present drops below the minimap, not over it. Main follow-up: profile fixed steps and test navigation across disconnected and multilevel map segments. |
| Endgame | A wide stationary last circle could stall until the time-limit draw; the UI did not distinguish arena loss from rival elimination. | A second, announced ring close applies only to terrain-certified finales. No new shrinking circle is forced onto uncertified ground. The recap attributes the final loss without showing a replay for ring damage. |
| Recovery/rematch | WebGL loss prohibits Resume, while the mode previously showed the loading screen behind a stale resume state. Rematch rebuilt the world/runtime. | Show a clear return-to-loadout action on renderer loss. Full runtime reuse for instant rematch needs an isolated reset of input, simulation, audio, replay and persistence, not a shortcut that leaks previous state. |

Verification boundaries: focused game tests and real-map headless paths do not verify render performance, physical touch/audio, or online networking. Retest the entire flow on the S25 Ultra before claiming a device FPS or latency result. Existing 135-second hard cap remains a valid draw if competitors are still tied; the game does not invent a winner.

## Street relays and ring movement

In the existing Solo and Duo VS AI route, three optional recovery windows run from seconds 6–23, 30–50 and 57–77 after touchdown. Follow the mint chevrons on the map to the corresponding 3D circle. Stay inside on foot for 1.5 seconds. Leaving the circle, switching floors, losing contact through an obstruction or getting in a vehicle breaks the hold.

The three stages award 15, 20 and 25 points respectively. They refill health first and then armor, both capped at 100. A nearby living Duo ally on the same level can recover health on the same completion. The recap reports secured relays and successful ally heals. Progress lasts one match and never writes to Career or weekly rewards.

The simulation searches for a clear walk from the local avatar, checking at most one 2.5 m segment per AI update. Each destination must remain in the future ring through the window's end. A window can expire without a relay when the player is airborne, driving or in an unsuitable area. The mini-map zooms in as the zone shrinks, tracking the existing north-up street paths. EDGE IN estimates the next 12 seconds at the player's current location and updates while moving. The outside warning takes priority.

Entrants returning to the ring and AI companions following their teammate now keep a short memory of the tangent around an obstruction. They also steer apart on the same level. Each move uses the existing collision world. The relay marker uses three reusable meshes with no new assets or independent timers.

Run the Battle Royale module tests, `node --test test/tirana27-royale-relay.test.mjs` for the real city collision world, and `npm run test:navigation --prefix webapp -- RoyaleRelay` for the HUD and Three.js resource lifecycle.

## Safe-zone compass

Local Solo and Duo now show an amber chevron alongside the white player heading. It follows the existing north-up compass. **GO** points toward the projected ring during the 12-second edge warning and toward the current ring when outside. **TURN** suggests a local detour. The meters shown outside describe the straight-line gap to the current edge. Actual travel can be longer.

An amber line previews up to 18 m of walking. **Next** gives the compass direction and walking distance to the first bend. **Path** shows the checked distance when the preview is straight. The open dot marks the end of the preview, which may still be outside the ring. When a longer route is unavailable, the immediate 1.8 m cue remains available where a clear step exists.

The search checks the same capsule, ground, ceiling and vehicle constraints as relay placement. Each AI update considers up to four edges, stopping new expansions after a 1.6 ms budget. A sweep in progress can finish. Reconnecting to the current step and validating passing vehicles are separate checks. Search is capped at 64 edge attempts. The plan expires after 2.4 seconds of simulation and is discarded on a large change of destination or position. Jumping or driving hides the guidance. No rival positions are read or shown.

Zoom backs out for a returning player within the cached street view. A final countdown shows the last 25 seconds of the 135-second round, including any last pause in ring movement. The clock follows simulation time and freezes with the match.

Run `node --test --test-isolation=none webapp/src/games/tiranastreets-november/battle-royale/*.test.mjs test/tirana27-royale-relay.test.mjs` for local rules, the real-world collision fixture and compass checks. Run `npm run test:navigation --prefix webapp -- RoyaleRelay` for HUD states.

## Local Solo and Duo movement

The existing match clock drives every runner. The round seed and seat index
give each entrant a stable walking pace, endurance threshold, destination
sequence and rhythm for returning to safety. A different seed changes the
early routes as well as the final circle. A short break from a prolonged
contest sends an entrant back to exploring while the ring still has room.
During the last close, the return and release thresholds scale with the
radius so participants can resume playing inside the five-metre circle.

- Runners spend stamina on actual running distance. Tired runners slow down,
  regain energy while walking or resting, and keep moving if the ring requires
  it. Rest gives no health or score. An invalid floor change or sudden world
  correction cannot move the avatar in one step.
- Every movement goal uses local spacing. After repeated loss of progress,
  the match shares the player's street path checker across the entrants.
  Only one runner can advance a route search per update, with up to four
  candidate edges per update and 24 per search. Ordinary movement still
  checks collision at each stride. A blocked plan can fail on disconnected
  floors or an enclosed street.
- A Duo teammate can catch up after separation, retrace a short bend and
  come closer when Turi starts an existing recovery relay. At most 18
  ground samples survive for six seconds in the current round. A jump,
  vehicle change or sudden position change clears them. Only a completed
  relay can restore health, subject to the existing distance, floor and
  visibility checks. The manual **Come here** cue still works.
- Animation reads each contestant's movement, current effort, intent and
  stamina. The round owns this state. Career progress, player inventory,
  scoring limits and weekly rewards remain separate.

The test below checks the active 30-seat Duo simulation for 24 seconds on
the Tirana collision map with a stationary player. Its diagnostic counts
runners travelling more than two metres, changes of intent and effort,
use of stamina and detour work. The update count measures AI decisions.
Rendering, network play and device frame rates require separate checks.

```sh
node --test --test-isolation=none --test-concurrency=1 \
  test/tirana27-royale-entrants.test.mjs \
  webapp/src/games/tiranastreets-november/battle-royale/royaleEntrants.test.mjs \
  webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.test.mjs
```

## Round map and Duo feedback

Open **Map** after touchdown in Solo or Duo. The runtime pauses the
match, clears held controls and shows the round map. Switch to **Street**
to center on Turi at four times the scale. Both views keep north at the
top and include footpaths. The nearest named surface road within 35 m
supplies a location hint. Bridges, tunnels and distant road extensions
are excluded. **Resume** continues the same match.

- The Duo panel gives distance, compass bearing, elevation difference,
  activity and stamina. A call can be acknowledged while the teammate
  is returning to the zone. When a preferred meetup point is blocked,
  the teammate now tests alternate positions. Movement still runs through
  the city collision solver. The cyan halo now requires a teammate within
  seven metres on a similar floor and overlapping map markers. Two distant
  players clipped onto the same map edge see a cyan bearing arrow instead.
  Double chevrons indicate an overlapping teammate above or below Turi.
  Both the live and paused maps use the same world-space comparison.
- During a relay charge, **ALLY LINKED** indicates an injured teammate
  is currently eligible for recovery. The game checks distance, floor,
  line of sight and health again on completion.
- **Review route** after a Duo round adds a cyan teammate path and a
  cumulative time together. This counts simultaneous on-foot proximity
  within seven metres at a similar height, regardless of intervening
  walls. It grants no rewards. Position corrections and missing teammate
  samples break the trail. Bad positions cannot stretch the replay scale
  or join two disconnected route segments.
  Rewinding shows health at the selected sample. The local replay omits
  rival paths and is cleared with the match.

Run the focused regression checks from the repository root.

```sh
node --test webapp/src/games/tiranastreets-november/battle-royale/royaleDuo.test.mjs
npm run test:navigation --prefix webapp -- RoyaleDuo RoyaleTrail RoyaleRelay --minWorkers=1 --maxWorkers=1
```

## Street movement, turns and moving together

In Solo and Duo, each decision starts from a snapshot of the entrants
and Turi. It records actual displacement between completed steps. A
position correction, jump, boarding a kart or changing level clears the
relevant velocity. Within five metres a runner tests the closest expected
approach over the next 0.64 seconds. A visible crossing can slow a runner
or cause a sidestep. A deterministic tie-break gives one seat priority at
a crossing. Turi always controls their own pace. Occlusion, different
floors and eliminated entrants suppress this response. Spacing is a
steering preference, so overlaps can still occur in confined spaces.

A runner now remembers the **world direction** of a successful move
around an obstruction. On an abrupt reversal they can stop briefly to
turn instead of switching direction at full speed. Each new movement
still goes through the existing world sweep and stride limit.

The projected ring eight seconds ahead gives tired runners and those
turning a corner extra time to move. A separate release threshold prevents
toggling between exploration and return at the edge. Entrants share one
set of at most three candidate landing points per AI update. A chosen
point can persist for 3.4 seconds while still inside the forecast. The
existing local path search retains its separate four-edge budget. A
clear destination alone does not guarantee a continuous path to it.

**Duo** can keep pace at one shoulder of a walking player. If that slot
becomes unsuitable, the companion checks the other side, then single
file. On arrival the companion can turn to face Turi. A wall prevents
successful arrival purely from horizontal proximity. Local velocity is
sampled over the current movement interval, since the player motor has
already advanced. Other runners use their last completed interval. The
movement check accepts Turi’s full 11.4 m/s Royale sprint and still resets
on large position corrections. The Duo panel can
report **Keeping pace**, **Making room**, **Following trail** or **Finding
a route**. The existing cooldown, recovery relay rules and ring limits
still apply.

Braking, accelerating or turning on the spot affects the local skeleton.
Hip compression, ankle placement, an opposing shoulder turn and gaze are
blended over the existing gait. A camera discontinuity clears the movement
impulses. The renderer never moves the avatar's simulation position from
these poses. The five bundled avatars keep their original skeletons and
materials.

From the repository root, run the following focused checks.

```sh
node --test --test-isolation=none --test-concurrency=1 \
  webapp/src/games/tiranastreets-november/battle-royale/royaleFootTraffic.test.mjs \
  test/tirana27-royale-presence.test.mjs \
  test/tirana27-royale-entrants.test.mjs
npm run test:navigation --prefix webapp -- RoyaleDuo RoyaleRelay RoyaleTrail --minWorkers=1 --maxWorkers=1
```

## Duo recovery and moving rendezvous

A companion below 100 HP can recognize a visible approach to an active
street relay from up to 15 m away. The approach has to be on foot and on
the same level. Turning away, getting into a vehicle or losing the clear
path cancels the early plan. A brief slowdown allows up to 0.58 seconds
of continuity. The companion checks up to four positions around the
marker and stops when the same distance, height and visibility checks
used for sharing succeed. The simulation still checks the actual award
after Turi's uninterrupted hold. The approach cannot trigger the reward.

The Duo panel distinguishes **Joining relay**, **Ready at relay**,
**Sharing relay** and **Recovered HP**. During the hold, the teammate shifts
weight, bends slightly and settles into a wider stance. A real shared
award triggers a single nod and release. Starting to move, calling the
companion or needing to return to the ring takes priority over waiting.
The gesture does not change player control, healing amounts or cooldowns.

When Turi is near the closing edge, the teammate looks for a meeting
point inside the eight-second forecast. Up to three checked positions
are considered. A short cache and release margin keep the meeting point
stable. **Meet inside ring** reports this state. The companion can then
resume following as Turi moves inside. A teammate's own return to safety
still takes priority over meeting. Retracing a loop now follows the
latest pass through a corner in the recent walking history. Disconnected
streets can still prevent a successful meeting.

Run the local AI and skeleton checks together, then check the Duo panel.

```sh
node --test --test-isolation=none --test-concurrency=1 \
  webapp/src/games/tiranastreets-november/battle-royale/royaleDuoLink.test.mjs \
  test/tirana27-royale-presence.test.mjs
npm run test:navigation --prefix webapp -- RoyaleDuo --minWorkers=1 --maxWorkers=1
```

### Reproducing the local relay comparison

Start the local 3D free-roam simulation at its default Tirana spawn with
civic walking off, the body grounded, Duo mode, 30 seats and zone seed 27.
Start the match clock at 6 s with Turi at 77 HP and his companion at 62 HP.
Step the match in 0.1 s increments. Once the first relay appears, each step
moves a copy of Turi's position 0.61 m toward its centre through the city
collision world's `move` function, with height 1.78 and step 0.28. Apply the
returned coordinates to the player and body. Stop walking within 0.52 m,
then keep stepping until the claimed marker disappears.

This scripted walk measured the companion crossing into the 7 m sharing
radius at 13.2 s in the updated simulation and 14.2 s on the previous
revision. Turi started the hold at 13.6 s. Both runs awarded 15 HP to
each participant at 15 s. These times are from one terrain fixture and
seed. Other routes and terrain may have different results. The comparison
viewer replays the two recordings using the updated rigs, a neutral floor
and interpolated positions. It does not measure mobile frame rate.
