# Tirana Racing Streets · Career

Open `/games/kartroyale`, then choose **Career**. The live entry point is
`KartRoyale.tsx` → `StreetCareerGame.tsx`. Race selection, loadouts and the
three-lap Pro grid share the existing renderer and input handling.

## 46 events

* **Street series** keeps the 20 original circuits, unlock order, rewards
  and IDs. The original starts and lap records stay intact.
* **Return legs** unlock individually when their corresponding street stages
  are cleared. Each event reverses the route and calculates a fresh grid,
  headings, cumulative distances, ordered sectors, turn cues and driving line.
  Separate IDs protect forward times and cached multiplayer geometry.
* **City Cup** starts unlocked and progresses independently. Finish in the top
  three in the first two rounds, the top two in rounds three and four and
  win the last two rounds.

| City Cup | Lap length | Boost strips |
| --- | ---: | ---: |
| Gjergj Fishta · Llagami | 648 m | 7 |
| Babë Rexha · Vaçe Zela | 1,059 m | 10 |
| Migjeni · Kole Koçi | 1,287 m | 13 |
| Bajram Curri · Ura e Nesherakut | 2,052 m | 22 |
| Karl Topia · Gjollesha | 2,692 m | 25 |
| Asim Vokshi · Panorama | 2,786 m | 28 |

The six cup routes use connected street loops from the existing Tirana world.
`careerCupRoutes.mjs` records the source face IDs from the half-edge graph
in `scripts/build-racing-urban-routes.mjs`. Each loop goes through the same
road-width, curve, clearance and start-grid code used for street racing.
These are closed game events. The shared street map and online catalogue
retain their original IDs and geometry.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Racing and progress

Each course card shows a four-colour route with the actual timing gates,
distance, bends, boosts, a finish target and a skill goal. During a race,
follow the turn cue, watch the closest position ahead or behind, recover a
stuck kart, or pause to restart or change the 3D racing line. Finishing
shows placing, time, earned XP and a retry button.

One rotating goal per event awards 50 local XP once. The five goals measure
125 km/h, 25 metres of drifting, a clean valid lap, one second of drafting
or an improvement over a previous valid lap. A skill can be earned on a
completed race even if the placing misses the stage target. Replays can
improve personal records. The four original tasks remain available.
`tonplaygram.racing-streets.career.v1` persists these additions per device.
Online results, incomplete races, time trials and mismatched IDs cannot
supply these rewards. Wallet and server balances are unchanged.

## Pro rivals and validation

Offline circuit and Career rivals cache a braking profile per track. They
sample signed turns by distance, anticipate upcoming bends, choose an
entry lane and hold back boost when the road quickly tightens. Existing
traffic checks can still deny a pass. The simulation uses the same kart
caps, fixed clock and handling as before.

A solo comparison against commit `3c992b7` ran three laps on each of the
20 original tracks. Total simulated time fell from 3,172.63 s to 2,662.27 s
(16.1%). The sum of impact counters fell from 95 to 48. That run isolated
one Pro rival. Human difficulty, full-grid collision rates and mobile FPS
need separate measurements.

Run this probe in `webapp/src/games/kartroyale` on both revisions.

```sh
node --input-type=module <<'JS'
import {STEP, TRACKS, createRacer, stepRace, makeTrack} from './simulation.mjs'
let seconds = 0, impacts = 0
for (const {id} of TRACKS) {
  const track = makeTrack(id)
  const r = createRacer(track, 'ai-2', 'AI', 2, true)
  const options = {localTrackRivals: true, localSteeringPolish: true}
  for (let i = 1; i <= 620 * 60 && !r.finished; i++) {
    stepRace([r], track, STEP, i * STEP, 'pro', options)
  }
  if (!r.finished) throw Error(id)
  seconds += r.finishTime
  impacts += r.impactId
}
console.log({seconds, impacts})
JS
```

Run the following from the repository root.

```sh
node --test --test-isolation=none webapp/src/games/kartroyale/careerCourses.test.mjs test/streetCareer.node.mjs test/streetCareerRoutesIntegration.test.mjs test/racingPaceUpgrade.test.mjs
node --test --test-isolation=none test/racingPhaseOne.test.mjs test/racingRacecraftTactics.test.mjs test/racingLapGhost.test.mjs webapp/src/games/kartroyale/sectorPractice.test.mjs
npm run test:navigation --prefix webapp -- StreetCareerGame StreetCareerRenderer RendererActionModes BaseKartRoyale.launch --maxWorkers=1 --minWorkers=1
```

## Personal ghost and sector practice

In Career, enable **Lap ghost** below the course card and start any of the
46 races. The lap timer waits for your own kart to cross the start line.
The race clock still includes the grid start. The first valid lap becomes
the reference for the next one.
The cyan kart is a visual comparison only. It uses the existing lap clock,
fades near real karts and stays out of collisions and positions. At each
gate the lap clock shows the cumulative difference against the best complete
lap. Recovering marks that lap invalid and clears its split.

After a race the fastest legal lap is compared against the prior record or,
on a first visit, the next fastest lap. The four sector buttons show elapsed
seconds and the split difference. An amber outline marks the largest loss.
Choose **Review lap replay** to compare two lines, scrub the speed trace,
change playback speed or select a different lap. The replay opens with the
same comparison shown on the card. The suggested sector follows the largest
loss of at least 0.005 seconds. Tapping a sector on the
results card starts a playable rolling run against that recording on the
loaded circuit. The coach shows pace and distance to the exit. Pause to
restart or return to the race results. Practice awards no XP and cannot
change supplies, lap records or the selected stage.

Ghost recording is optional. The setting uses
`racingRoyal.careerTiming.enabled`. The separate device archive
`racingRoyal.careerTiming.v1` keeps up to 12 recent best recordings, with
a cap of 520,000 JSON characters. Keys include the course, geometry,
handling revision and kart. Archive eviction only affects this optional
replay history. Full-race records, unlocks, VS AI and time trials keep their
existing storage. The game writes progression first and checks a recording
against the player's four sector times before updating this archive. A
quota failure leaves the current review available. Restarting or exiting
mid-race discards the uncommitted recording.

Additional focused tests run from the repository root.

```sh
node --test --test-isolation=none webapp/src/games/kartroyale/{careerTiming,sectorPractice}.test.mjs test/racingLapGhost.test.mjs test/streetCareer.node.mjs
npm run test:navigation --prefix webapp -- StreetCareerGame RendererActionModes SectorPractice.navigation ReplayCurves --maxWorkers=1 --minWorkers=1
```
