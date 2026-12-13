# TonPlayGram Arena

The venue lives under `webapp/src/games/shared`. WebGL games build the hall in their own scene so the board, scoring, cameras, controls and character models stay with the host game. The venue uses original geometry and canvas artwork. No new external artwork or models are required.

| Layout | Games | Audience |
| --- | --- | --- |
| Circular stands | Air Hockey, Table Tennis, Snake & Ladder, Four in Row, Chess, Checkers, Ludo, Domino, Murlan, Texas Hold’em, Pool, Snooker | Eight sections with four rows and 240 spectators |
| Side galleries | Royal Range | Two raised galleries with 180 spectators |
| Open city | Tirana 27 | Keeps the existing sky and city. A procedural sky and silhouettes supply reflections. |

Racing already uses local lighting. Top-down and close views may show very little of the crowd. Table Tennis retains a lightweight software court on devices without WebGL.

## Integration

1. Mount `installTonPlayGramArena(scene, renderer, {game, radius, floorY, x, z})` after the playing surface is positioned. The radius measures the distance from the centre to the front row. Coordinates are local to the venue's parent. Domino passes its runtime Three.js namespace as `three`.
2. The host runs its normal render loop. A scene callback updates the audience, using the camera in venue space to hide near stands and the overhead rig. Input rays pass through all venue meshes.
3. Call `venue.cheer()` for scores, wins or other highlights. A single instanced mesh draws the spectators. Individual poses update at most 24 times per second. Reduced motion holds the audience still.
4. Call `venue.dispose()` before disposing the host renderer. It releases textures, meshes, materials and the reflection target, and restores the previous scene settings when still owned by this venue.

## Store and downloads

Old room identifiers remain readable for inventory and receipts. The catalogs omit room sales. A stale purchase with any retired room returns HTTP 410 before the account is charged. The remaining items can be purchased after refreshing the store.

The importer skips the old environments. The packaging step also filters previously downloaded copies and their mappings. Verified source locks and local caches stay intact. Check the final `pwa/game-packs/tonplaygram-app.json` and external URL map after a production build.

## Verification

From the repository root, run these focused checks with the project dependencies installed.

```sh
node --test test/arenaStore.node.mjs test/dominoRoyalHdriCatalog.test.js test/dominoRoyalLifecycle.node.mjs test/copyPublicAssets.node.mjs test/murlanArenaLightingLifecycle.node.mjs test/polyhavenInventory.node.mjs
npm run test:navigation --prefix webapp -- tonPlayGramArena arenaSpectators
npm test -- --runInBand --runTestsByPath test/storeDelivery.test.js test/checkersBattleHdriCatalog.test.js test/texasHoldemArenaPreload.test.js test/texasHoldemInventoryConfig.test.js
```

In a browser try an angled view at `/games/fourinrowroyale`, the 2D and 3D cameras in Chess, and a scored point in Table Tennis. Check for a single audience, clear board interaction and no HDR or EXR requests. Exit and re-enter to check resource cleanup.
