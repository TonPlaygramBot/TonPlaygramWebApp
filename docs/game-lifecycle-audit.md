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
