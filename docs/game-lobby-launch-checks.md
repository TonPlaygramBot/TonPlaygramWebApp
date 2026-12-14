# Game lobby launch checks

The mobile review covered the 13 catalog lobbies outside Tirana 27 and Tirana Racing Streets. A local Chromium harness rendered the lobby components with the project stylesheet at 320 × 680 and 390 × 844 CSS pixels. The harness used a memory router and substitute account responses, blocked external requests and checked visible controls against the viewport. All 26 views rendered with no uncaught page exceptions or horizontal overflow. Some missing option images switched to the existing emoji fallbacks. No physical devices, live accounts, payments or production servers were involved.

Texas Hold’em now uses its two available mode columns and local card icons. The enabled online choice no longer says it is unavailable. Its existing stake, matchmaking and account checks remain in effect. A missing TypeScript declaration for the app’s Back button bridge had prevented the readiness suite from loading.

The bot now loads the native image libraries when it generates a receipt. This allows lobby invitations and game startup to run without loading those binaries. A working native canvas installation is still needed for receipt images. The two server lobby tests no longer overwrite a previous web build’s entry page.

## Automated coverage

| Games | Selected checks |
| --- | --- |
| Air Hockey, Checkers, Chess | Arena model loading, taps and legal moves, lobby helpers, pointer mapping and graphics recovery |
| Domino Royal, Texas Hold’em, Murlan | Arena restart, card controls and assistance, readiness and lighting teardown |
| Pool Royale, Snooker Royal | Tournament invitations, competition flow, first break, startup, controls and HUD |
| Snake & Ladder, 4 in a Row, Ludo | Lobby routes, queue cleanup, dice and turn handling, pointer release, local and remote match updates |
| Tennis Royal, Table Tennis Royal | Touch controls, match state and two-client loopback Socket.IO sessions |

The selected runs covered 218 tests, including 119 Node tests, 82 Vitest tests and 17 Jest tests. These include source checks and gameplay logic. A passing lobby check alone cannot establish full-match performance on a phone.

One Node test connects two to eight local Socket.IO clients across 12 starts for 11 games. It checks that everyone sees the same table and roster. Both three-seat and four-seat Ludo also check board synchronization. Tennis and Table Tennis each have a separate two-client socket test. The Snake waiting-room test checks joining before and after the second seat fills.

The multi-game test creates eight users in a disposable MongoDB instance on loopback before the deposit requests. It always uses its own generated database address. Chess stake reservation remains disabled in this fixture. The run used MongoDB 7.0.24, a local copy of the embedded chess gateway compiled from this checkout and a longer startup allowance on a busy machine. The socket event deadlines are unchanged. For a local rerun, build the embedded chess gateway and provide an installed MongoDB binary with `MONGOMS_SYSTEM_BINARY` if automatic downloads are unavailable.

```sh
node --test --test-isolation=none test/onlineLobbyCancelAdapters.node.mjs test/chessLobbyHelpers.test.mjs test/chessSceneRecovery.node.mjs test/checkersLaunch.node.mjs test/dominoRoyalLifecycle.node.mjs test/texasControlTap.test.mjs test/murlanArenaLightingLifecycle.node.mjs test/airHockeyModel.node.mjs test/snookerModuleStartup.node.mjs test/snookerControls.node.mjs test/poolRoyaleBreakLifecycle.node.mjs test/tableTennisTouch.test.mjs test/tennisSwipe.test.mjs test/ludoBattleGameplay.test.mjs test/snakeRoutes.node.mjs test/tennisRoyalIntegration.test.mjs test/tableTennisRoyalIntegration.test.mjs
npm run test:navigation --prefix webapp -- --maxWorkers=1 useGameOrientation SceneStartupError boardPointer matchReadout PoolOnlineTournament PoolCompetitionMatch SnookerMatchHud CardArenaBoundary TexasSurface MurlanPlayAssist fourInRowPointer matchmakingEndpoint
npm run test:snake --prefix webapp -- --maxWorkers=1 SnakeAndLadder.snake
npm run test:fourinrow --prefix webapp -- --maxWorkers=1 FourInRowRoyal.fourinrow
npm test -- --runInBand --runTestsByPath test/restoredOnlineReadiness.test.js test/texasHoldemOnlineState.test.js test/gameInviteUrl.test.js test/lobbyUtils.test.js
node --test --test-isolation=none bot/tests/gameInviteNotification.test.js test/tennisRoyalSocket.test.mjs test/tableTennisRoyalSocket.test.mjs
LOBBY_TEST_STARTUP_MS=100000 node --test --test-isolation=none test/allGamesOnlineMatchmaking.test.js test/lobbyWait.test.js
```
