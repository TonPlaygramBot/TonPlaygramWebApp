# Chess Battle Royal · Tactics

Open **Tactics** in the third mode slot of `/games/chessbattleroyal/lobby`. Tap a piece and then a highlighted square to play. Dots mark legal destinations and rings mark captures. The player always faces their own pieces, including in Black's six positions. The title opens a puzzle selector with a results page. The arrows switch positions at any time.

Six positions ask for immediate checkmate. Six require mate in two moves. The series includes castling, en passant, a knight promotion, a quiet move, a sacrifice, Boden’s mate and Légal’s mate. The positions are hand-authored studies and reconstructions of standard chess patterns. Original inline SVG pieces keep the board legible without a chess font, WebGL or asset requests.

Each exercise uses the same FEN, move generator, move application and game outcomes as the match. The first hint points out a pattern and the second gives coordinates. Hints never decide wins. For two-move exercises, the solver checks each legal defence for a mating continuation. A refutation supplies a concrete reply for the player to review. Each successful first move in this set forces one reply, played after 850 ms. Changing puzzle, restarting and closing discard queued replies. Every legal checkmate counts, including the three possible finishes of **Three ways home**.

Solving earns a check mark. A fresh solve without hints or retries earns a star. The best per-puzzle marks are stored in `chessBattleRoyal.tactics.v1` on the device. If storage is unavailable the session still works. There are no wagers, rewards or new network calls from the board. The lobby blocks the local activity during online seat checks and matchmaking. Closing returns to the previous lobby choices.

## Verification

From the repository root, run

```sh
node --test --test-concurrency=1 test/chessTactics.node.mjs test/chessRules.node.mjs test/chessLobbyHelpers.test.mjs
npm run test:navigation --prefix webapp -- TacticsBoard boardPointer --maxWorkers=1 --minWorkers=1
```

The puzzle tests enumerate every legal first move, verify the unique winning starts and legal defences, and confirm that the original FEN remains unchanged. The component tests exercise the lobby with stubbed account and transport services. Chromium touch emulation covered the 12 solutions at 390 × 844, including promotion and progress after reload, and the first puzzle at 360 × 800 and 430 × 932. Browser checks used the standalone React board. Live matchmaking and hardware performance were outside these checks.
