# Tirana 27 · Local Battle Royale and street traversal

## Playing

Choose **Battle Royale → Solo Vs AI** or **Duo Vs AI**. The standard central flight remains available. **Drop area** also offers [five streets with accessible terraces](tirana27-residential-roof-stairs.md). Leave the suggested landing pin in place and allow the parachute to land. Walk up the steps, following the turn on a side flight. All five work in Career free roam as well.

Walk up to a low boundary, face it and use **VAULT** or **CLIMB** on the HUD. On a keyboard press **X**. The higher animation needs a standing approach. The path checks the actual lip, overhead clearance, landing height and the vehicle fleet. A blocked exit suppresses the prompt. If a car takes the landing during the move, the simulation returns to the takeoff if it is clear. Interruption releases the motor to gravity. The climb uses the existing Turi rig and holds free hands toward the wall edge until the body clears it.

## Local contestants

- A hit records the source ID. A new perception check decides whether a response is possible. Losing sight leaves an expiring observation. A hidden source cannot supply a new position.
- Movement, stamina and the current zone affect pursuit, lateral motion, recovery and cover. Targets remain subject to the opening grace period, simultaneous damage accounting and Duo team checks.
- Entrants carry finite reserves. They scan for compatible pickups, move to them, and check visibility before collecting. Capacity and reload time come from the existing item catalog. Movement and recoil use the weapon grips from the same character presentation. Only the simulation commits a shot.
- The render layer blends two-hand support, movement, recoil, cover and reload. A separate correction fits the Night helmet to its bind pose. No new character asset is downloaded.

## What is mapped

The [perimeter register](tirana-yard-enclosures.md) and [street fixture register](tirana-verified-street-signals.md) identify sources, filters and regeneration steps. Geography © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The December 12, 2026 Geofabrik Albania extract was compared with the project data. Google Street View requested verification at Todi Shkurti during this pass. No new street panoramas were verified or imported.

The physical layer uses the streamed panel footprints and selected trunk and signal bases in solo Career and local Battle Royale. Trunks and signal poles cannot be used as landing platforms or fractured as buildings. Openings remain walkable, and hedges are visual. Older inferred yard decoration remains separate from the mapped collision layer. Missing parcels, walls and private gates require additional source evidence. Heights, widths and finishes with no source tags are model estimates. The added stairs are game features.

## Reproducing the audit

Run from the repository root with Node 24.

```sh
node webapp/scripts/tirana/auditRoyaleTraversal.mjs
game=webapp/src/games/tiranastreets-november
node --test --test-isolation=none --test-concurrency=1 "$game"/street-career/{wallTraversal,turiVaultPresentation,royaleRoofStairs}.test.mjs "$game"/battle-royale/*.test.mjs test/tirana27-royale*.test.mjs test/tiranaRoyale*.test.mjs test/tiranaFullBodyCareer.test.mjs
npm run test:navigation --prefix webapp -- RoyaleCamera.navigation RoofStairVisuals.navigation RoyaleDropPlanner --maxWorkers=1
```

The audit starts a standing capsule 0.83 game metres from either side of each physical panel midpoint. A valid attempt must hit that specific panel and produce a clear path. The shipped map yielded 1,960 accessible midpoints across 1,987 spans, 1,950 from both sides, with 1,905 using the higher climb. These numbers cover obstacle geometry at the sampled approaches. Live traffic can still block a landing.

The same check found 8,007 trunk and 190 pole colliders. Each new match site had 29 clear bot placements plus the local player in a seeded Duo round. The automatic glide test separately checks arrival, and the stair tests check the return walk. Rendering rate and device performance need separate measurement.
