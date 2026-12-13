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

## TPG branding and spectators

The arena uses the TPG currency artwork from RoomSelector. The ribbons and floor share one pending image decode. Their fallback coin is drawn immediately and a released scene detaches its image listeners. Warm and cool light pools are baked into the original concourse mesh and floor atlas so the light budget for balls, tables and playing pieces stays unchanged.

One instanced draw serves either audience size. Each seated person has 618 triangles. A shared 512 × 512 atlas holds facial detail, clothing and hair. The audience shader uses 15 attribute locations, including the instance matrix. In a two-cycle desktop WebGL test the isolated crowd released its geometry, atlas and shader program after each cycle.

## Cue table startup

Both tables combine measured surface data with generated geometry. Measurements retain the original contact faces and markings. The smaller first textures are temporary on regular connections.

| Game | First playable model | Refinement |
| --- | --- | --- |
| Pool Royale | Showood's 14 original surfaces are reconstructed from local samples, including repeated index spans. The existing dimensions and cushion solver are retained. | Cloth colour and bump maps refine off the main thread. A restricted webview can use small batches on the main thread. Wood fallback generation is deferred until needed. |
| Snooker Royal | One 1,313,252-byte profile reconstructs 22 parts and starter levels for 21 maps. The eight feet use one shared profile, placements and seam corrections. | Native maps stream individually after the table is ready. Save Data keeps the lighter levels. Older offline packs can use their original table file. |

The isolated Snooker table originally requested 73,089,043 bytes across 22 files. The startup reduction of 98.2% measures the initial table request only. Streaming the original maps later still consumes bandwidth and GPU memory. In a 390 × 844 Chromium WebGL comparison with the same camera, the original and fully refined table PNGs had identical SHA-256 hashes. This comparison excludes the surrounding scene, which changed.

See the [Pooltool model source and regeneration notes](../webapp/public/models/pool-royale/showood-seven-foot/README.md) and the [MesXwi licence](../webapp/public/assets/snooker-royal/mesxwi/NOTICE.md). The latter specifies CC BY-NC 4.0. Commercial distribution requires separate rights.

For Pool, the isolated Showood comparison used the same cameras and lighting in Chromium with 128 px cloth, 256 px pocket maps and all material maps ready. The 3D bounds matched. At 640 × 960, 716 pixels differed in the overhead view and 91 in the low view. These checks cover those two views and texture settings only.

The web build prepares the PWA icons and the shared cue marker before collecting game packs, including when CI skips native postinstall. To regenerate just these files, run `node webapp/scripts/generate-native-assets.mjs --web-only`. The cue image belongs to the Pool and Snooker pack, and the cloth worker ships in the shared game runtime.

```sh
npm run test:navigation --prefix webapp -- arenaGraphics arenaSpectators tonPlayGramArena
node --test test/boardArenaLoading.node.mjs test/poolRoyaleProcedural.node.mjs test/poolRoyaleShowoodGeometry.node.mjs test/woodMaterials.node.mjs test/snookerNativeTextures.node.mjs test/snookerUploadedTable.node.mjs
```
