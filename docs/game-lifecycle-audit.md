# Game startup, navigation and mobile input

This pass follows the routes mounted by `webapp/src/App.jsx`. It covers a specific set of startup, input and lifecycle problems.

| Active game | Finding and change |
| --- | --- |
| Domino Royal | The runtime stylesheet targets every canvas, button and page body. The table now removes its own stylesheet on exit even while loading. Failed imports show reload and lobby actions. The build version remains part of the module URL. |
| Chess Battle Royal | A mobile tap could reach both touchend and click. Releasing a camera drag could also activate a square. One primary pointer now owns the gesture. Pinching, losing capture, hiding the page and leaving the table cancel a pending tap. |
| Air Hockey | The host could end the render loop before the 50 ms score transmission window opened. The last frame now sends the final state once. The guest drains the latest pending mallet input on a subsequent frame and shows single-goal feedback. Physics waits for the next serve after scoring. |
| Murlan Royale and Texas Hold'em | A failed scene setup could leave an empty board and live controls. The route now unmounts the failed table and offers reload or lobby navigation. |
| Texas Hold'em, Pool Royale and Snooker Royal | A successful orientation lock previously survived table teardown. A shared hook releases the game's lock and guards against stale grants on a route change. |

The active input and startup paths in Checkers, Four in Row, Snake and Ladder, Ludo and Table Tennis already had cancellation, pause or graphics recovery handling in the areas reviewed. This pass leaves their rules and controls unchanged.

## Focused checks

Run from the repository root.

```sh
npm run test:navigation --prefix webapp -- gameTextChat boardPointer CardArenaBoundary useGameOrientation SceneStartupError SnookerMatchHud --maxWorkers=1 --minWorkers=1
node --test --test-concurrency=1 webapp/src/components/airHockey/*.test.mjs test/airHockeyModel.node.mjs test/chessSceneRecovery.node.mjs test/chessRules.node.mjs test/dominoRoyalLifecycle.node.mjs test/dominoRoyalHdriCatalog.test.js test/murlanArenaLightingLifecycle.node.mjs test/murlanMatchSound.node.mjs
```

The UI tests dispatch DOM events and simulate failures. The relay tests inspect emitted packets with a test socket. On-device QA still needs two connected players finishing a match, changing rooms and rematching, plus real rotation and multi-touch checks inside Telegram.

## Race awareness, point scores and board gestures

**Tirana Racing Streets.** The portrait view hides the full standings during a race. A small driver-relative display below the map shows karts immediately alongside and up to 10 m behind. The green arrow is the player. Orange markers indicate overlapping kart lengths. A chevron highlights a rival closing quickly from the rear. The display uses positions, headings, track progress and elevation from the existing race frame. Distance and heading checks filter other decks and nearby bends. This is a proximity estimate, with no raycast or new simulation or network updates. The display disappears when clear. Disable *Kart proximity radar* in Game settings. This choice is local to the device.

For a race with at least two valid measured laps, the results now show an ideal lap assembled from that session's four quickest splits and the sector with the largest gain over the fastest full lap. Invalid or incomplete laps are excluded. Only completed laps remain eligible for the existing records and awards.

**Table Tennis Royal.** The score strip identifies deuce, game point and match point from each player's perspective. It follows the two-serve rotation, changes to one serve each at deuce and labels expedite play. The finish panel compares games and points from the recorded scoreboard, marks partial games on early exits, and offers explicit play-again and lobby controls. If an online game finishes behind the pause sheet, the result replaces the retirement prompt.

**Four in Row.** A primary tap must begin and end in the same playable column on the player's turn. Camera drags, pinches, board changes, capture loss, hidden tabs and focus loss cancel the gesture. Chess and Four in Row share the low-level pointer handling.

```sh
node --test --test-concurrency=1 webapp/src/games/kartroyale/kartRadar.test.mjs webapp/src/games/kartroyale/racePhaseCue.test.mjs test/racingCircuitBook.test.mjs
npm run test:navigation --prefix webapp -- BaseKartRoyale.launch matchReadout boardPointer fourInRowPointer --maxWorkers=1 --minWorkers=1
npm run test:fourinrow --prefix webapp -- --maxWorkers=1 --minWorkers=1
node_modules/.bin/tsc -p tsconfig.tabletennis.json
webapp/node_modules/.bin/tsc -p webapp/tsconfig.kart.json
```

These tests use synthetic race frames, the actual singles scoring rules, simulated service responses and DOM input events. On-device layout and multiplayer timing still need live checks.

### Racing type checks

Run `cd webapp && node_modules/.bin/tsc -p tsconfig.kart.json`. The Kart project uses JavaScript modules for vehicle definitions, scenery and shared simulation data. Enabling `allowJs` in this no-emit project lets TypeScript infer their exports where there is no handwritten declaration. The strict TypeScript options remain inherited. This check does not turn on diagnostics inside every JavaScript file.
