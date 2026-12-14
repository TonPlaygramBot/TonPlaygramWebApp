# TonPlayGram Arena

The venue lives under `webapp/src/games/shared`. WebGL games build the hall in their own scene so the board, scoring, cameras, controls and character models stay with the host game. The venue uses original geometry and canvas artwork. No new external artwork or models are required.

| Layout | Games | Audience |
| --- | --- | --- |
| Circular stands | Air Hockey, Table Tennis, Snake & Ladder, Four in Row, Chess, Checkers, Ludo, Domino, Murlan, Texas Hold’em, Pool, Snooker | Eight sections with four rows and 240 spectators |
| Side galleries | Royal Range | Two raised galleries with 180 spectators |
| Open city | Tirana 27 | Keeps the existing sky and city. A procedural sky and silhouettes supply reflections. |

Racing already uses local lighting. Top-down and close views may show very little of the crowd. Table Tennis retains a lightweight software court on devices without WebGL.

## Integration

1. Mount `installTonPlayGramArena(scene, renderer, {game, radius, floorY, x, z})` after the playing surface is positioned. The radius sets the minimum distance from the centre to the front row. Coordinates are local to the venue's parent. Domino passes its runtime Three.js namespace as `three`.
2. The host runs its normal render loop. A scene callback updates the audience, using the camera in venue space to hide near stands and the overhead rig. Input rays pass through all venue meshes.
3. Call `venue.cheer()` for scores, wins or other highlights. A single instanced mesh draws the spectators. Individual poses update at most 24 times per second. Reduced motion holds the audience still.
4. Call `venue.dispose()` before disposing the host renderer. It releases textures, meshes, materials and the reflection target, and restores the previous scene settings when still owned by this venue.

## Room scale and lighting

The front row sits six local metres from the centre. The venue scales its architecture by the larger of `radius / 6` and the optional `unitsPerMetre`. When a court needs extra clearance, the chairs and spectators keep the declared metre scale. Their positions and camera clipping stay aligned with the wider terraces. This keeps the host's existing furniture clearance and follows the same parent transform on resize. The venue never moves the table, player, camera or input plane.

| Hosts | Scale reference |
| --- | --- |
| Pool Royale and Snooker Royal | Surface-to-floor distance divided by 0.78 m or 0.84 m respectively. The two provided Snooker variants use their existing playfield scales. |
| Air Hockey | Fitted model depth below the playing surface, with a nominal 0.80 m table height. |
| Chess, Ludo and Snake & Ladder | The existing nominal player height before applying individual model adjustments, based on 1.78 m. |
| Four in Row and Checkers | The host table plane and base ground height, based on a 0.76 m table. |
| Table Tennis | The WebGL court corners need more room than the centre line. A front row at 7.3 leaves 0.4 between the barrier corners and the fascia. The older renderer scales from its player model. |
| Domino, Murlan and Texas Hold’em | The table height uses a 0.76 m reference. Existing furniture and perimeter distances set the minimum radius. |

These are visual reference sizes. Each host keeps its own physics units and any stylised player proportions. Pass `tableSize: [width, depth]` in host units to bake an elliptical contact shade into the varnished floor texture. The atlas includes the local TPG artwork. A segmented overhead light ring contributes highlights to the reflection map during setup. It adds no lights to the running game.

The circular room includes 240 individual padded chairs, illuminated aisle numbers, tread lighting, handrails, recessed panels and overhead light housings. All eight terraces and the ceiling share one material. The ten static meshes including the floor contain 22,826 triangles. The side galleries use three static meshes and 8,532 triangles. These counts exclude the spectators and host game.

Each terrace has three recessed light banks below the upper ribbon. The centre bank casts warm light and the two flanking banks cast cool light. The five-cell housings, lenses and rear wall falloff use the existing terrace geometry. The 24 banks add 960 static triangles in total. Seat angle relative to the terrace, row distance and the animated surface normals determine the light reaching hair, jackets and raised hands. The score sweep shares a single uniform with the audience. The gallery layout keeps its existing lights.

The satin floor shader calculates the reflection of both ceiling rings and the perimeter lighting from the camera ray. The table footprint dims the reflected light beneath the feet. The floor and LED edges share a brief amber sweep on a score. This uses the existing render pass, with no extra cameras or framebuffer. The printed lettering, game lighting and controls stay unchanged. The floor uses a solid finish if canvas rendering is unavailable.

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

The arena uses the TPG currency artwork from RoomSelector. The ribbons and floor share one pending image decode. Their fallback coin is drawn immediately and a released scene detaches its image listeners. If the final texture is disposed during a stalled decode, the next venue retries the image. A late response from the retired venue cannot replace the new request. Warm and cool light pools are baked into the original concourse mesh and floor atlas so the light budget for balls, tables and playing pieces stays unchanged.

At most one instanced draw serves either audience size. Each seated person has 619 triangles, including a contoured brow, cheekbones, recessed eye sockets, a curved cap bill and articulated hands. The front of the head uses more detail than the area covered by hair. A shared 512 × 512 canvas atlas draws eight portraits, four base outfits, hair, caps, watch straps and fingers. Seeded variations add open jackets with contrasting tees, shirt stripes, knit hats, multiple hair lengths and scarves with folded collars and two hanging ends. The scarf and knit cuff reuse the cap bill vertices when the person has no visor. Fans shift their weight from the pelvis while the shoes stay planted. The audience shader uses 15 attribute locations, including the instance matrix. Each animation update writes 64 bytes per submitted seat in one interleaved buffer.

Each hand has four tapered fingers and a separate thumb. The former rounded tips supply the same triangle budget for the finger shapes. Wrist rotation and fingertip spread follow the lift of that arm. Applause still brings palms together at the original contact time. Neck, lap and seat shading follow each pose. Shoulder piping, contrast cuffs and knit sleeve bands use the existing clothing shader. All of these updates reuse the existing textures and attribute locations.

With a 74° perspective view at (2.7, 3.6, 4.0) aimed at (0, 1.6, 0), the isolated bowl rendered 135 fans and 106,391 total triangles in 11 draws in Chromium WebGL at 1152 × 720. The same view before this lighting and hand pass rendered 105,431 triangles in 11 draws. A tighter 42° view from (0.1, 1.1, −2.6) towards (0, 2.2, −7.1) submitted 40 fans in one of six draws in both versions. The captures used software WebGL and measured draw counts only.

The venue passes its render camera and world transform to the crowd. Conservative bounds include raised arms, forward lean and shoes. When the camera changes, only the seats intersecting the view are packed into the front of the instance buffers. Each person keeps their original seat, wardrobe, facial features and animation timing on re-entry. The complete audience remains available to stereo views and callers without a camera. An unchanged projection and transform skip the visibility scan.

The circular venue's 240 seats previously submitted 148,560 audience triangles for every view. With a 48° camera at local (2.35, 1.96, 2.74) looking at (0, 0.99, 0), the 390 × 844 projection submits 34 fans and 21,046 audience triangles. At 16:10 it submits 83 fans and 51,377 triangles. A tight overhead view from (0, 4, 0) at the centre submits none. These are geometry counts for the specified views. They do not measure frame rates on a phone.

Seat origins are cushion tops. The local positive Z axis faces the playing area. Seat height and lateral offset guide each viewer’s gaze toward play. Head turns, blinks, breathing, folded arms, applause and waves vary between spectators with a repeatable seed. Shoulder width determines how far the hands travel when clapping. Score reactions include staggered arm lifts, toe taps and facial movement. Reduced motion freezes the pose buffer, facial animation and lighting sweep. The table games that seat Turi use a separate skeletal adapter that keeps his feet slightly apart and his hands over his thighs. Passing `{ arms: false }` preserves the host game’s hand animation.

### Texas Hold’em

Drag around from the table toward your own chair to see Turi. The view widens as you turn back. Normal play and overhead shots omit his mesh. The avatar button still starts live video. Texas mounts the local player's original GLB asynchronously, adjusting his seat height when the chair changes. On Save Data connections Texas waits until the first turn past the side of the table before requesting the model.

Seven opponent profiles reuse the Domino wardrobe IDs on three local bodies. The original Ready Player Me Chess avatar and both CC0 Quaternius characters retain the [existing credits and terms](../webapp/public/assets/table-tennis/CREDITS.md). The other historical avatar downloads have been replaced with local variations, so each profile can have different clothing without requesting seven high-resolution GLBs. Their appearances differ from those historical models. The table loads each base model once, outside the deal loop. A player who changes seats keeps the on-screen labels and live avatar controls.

The seated models use two-hand card inspection, a folding sweep, a chip reach and a checking tap. Each begins from the real game action. Reduced motion keeps the resting pose. The opponents update at most 24 times per second, with half-rate idle motion on smaller GPUs. Run `node test/texasOpponents.node.mjs` to verify real skeletons, the seat layout, wardrobe and hair alignment, gestures, online seat changes and resource cleanup.

Run `node test/turiCardPlayers.node.mjs` for real model, seat ownership, camera, material and cleanup checks.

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
npm run test:navigation --prefix webapp -- arenaFinish arenaGraphics arenaSpectators arenaVisibility tonPlayGramArena
node --test test/boardArenaLoading.node.mjs test/poolRoyaleProcedural.node.mjs test/poolRoyaleShowoodGeometry.node.mjs test/woodMaterials.node.mjs test/snookerNativeTextures.node.mjs test/snookerUploadedTable.node.mjs
```

## Board and card furniture

The shared furniture in `games/shared/arenaFurniture.js` generates its profiles locally. Each chair uses one indexed upholstery mesh and one indexed frame mesh. Clones share the two geometries. The cushion sits at `seatY`, the feet rest at `floorY`, and local positive Z points toward play. Parent scales and seating directions remain under each game's control.

| Existing selection | Generated profile |
| --- | --- |
| Ruby and Violet | Upholstered club chair with a channelled back, armrests and swivel column |
| Teal, Slate and Frost | Curved open back, padded arms and sled runners |
| Amber and Leather | Open lumbar panel and four splayed legs |
| Classic Octagon | Fluted centre column with four collars |
| Grand Oval | Twin turned columns |
| Diamond Edge | Paired angled trestles with a crossbeam |
| Hexagon Table | Faceted centre column |

Chess, Checkers, Murlan and Ludo use the chair profiles for colour themes. Four in Row keeps local seating visible while an imported chair loads. Imported selections retain their original models. The table options available in each game still follow its inventory. A support uses two meshes, including trim that follows the actual tabletop outline. The host supplies the floor and preserves the playable surface height. Changing the furniture releases only the geometry owned by that table.

Ludo fits the imported model inside an unscaled board parent so a change of table cannot scale the dice or pieces. Checkers keeps the underframe away from the players' legs. Its fixture uses the active floor and rail heights, two skinned actors and 8 mm clearance in game coordinates. The checks cover the four procedural profiles and an imported mesh fixture. Remote chair and table models vary in shape and have not all been visually verified. Domino's standalone furniture and the surfaces of the cue sports keep their separate geometry.

Run `node --test --test-isolation=none test/arenaFurniture.node.mjs test/checkersTableClearance.node.mjs test/boardArenaLoading.node.mjs test/murlanArenaLightingLifecycle.node.mjs` to check dimensions, directional support, material edits, board persistence, actor clearance and cleanup.

## Circular stand rendering

The eight terraces and the roof keep their original 22,730 indexed triangles. A camera change tests the bounds of consecutive groups of 24 quads in local space and trims invisible ends of each draw range. Each mesh still uses at most one range. The renderer keeps full ranges for stereo and restores them when no camera is supplied. Moving the parent or changing the projection refreshes the bounds test. The floor, table and players use their own geometry.

The table compares Three.js sphere culling alone with the additional range test. All rows use a 48° vertical field of view with near and far planes of 0.01 and 45 in venue units. The counts include the terraces and roof only. These are CPU geometry checks. They do not measure browser frame rates, GPU timings or total draw calls.

| View | Camera → target | Previous triangles | Current triangles |
| --- | --- | ---: | ---: |
| Portrait orbit, 390 × 844 | (2.35, 1.96, 2.74) → (0, 0.99, 0) | 17,596 | 4,224 |
| Overhead, 390 × 844 | (0, 4, 0) → (0, 0, 0) | 12,476 | 0 |
| Landscape orbit, 16:9 | (2.35, 1.96, 2.74) → (0, 0.99, 0) | 22,730 | 8,592 |

The same nine meshes now use 1,000,120 bytes of vertex data, down from 1,454,720. Their 136,380 bytes of indices and 32-bit positions are unchanged. Normalized 16-bit colour and UV attributes keep the maximum UV rounding below 0.008 pixels on the original 1024 × 512 atlas. The lamp background uses an 8 × 8 repeating tile and four strip fills in browsers with canvas patterns. The fallback paints the original 8,192 dots.

Run `npm run test:navigation --prefix webapp -- arenaBowlVisibility arenaVisibility arenaReadout arenaGraphics tonPlayGramArena` for camera changes, clipping, packing, score updates, sightlines and cleanup. The visibility test checks that every omitted triangle lies entirely outside at least one camera plane.

## Match displays on the arena ribbons

Twelve WebGL hosts supply a small `readout(show)` callback. It reads the current public match data before a visible frame. The two panels use the fourth row of the existing ribbon texture. They face the main camera axes on the upper tier and the diagonal views on the lower tier. The sponsor artwork and TPG icon remain separate. Games without a callback and the gallery layout keep their original branding.

- Air Hockey, Table Tennis, Snooker and Albanian 61 Pool show points. Table Tennis highlights service and switches to games won at match end. Other Pool variants indicate the turn. Practice and replay can replace the live labels.
- Chess, Checkers and Four in Row show turns and results. Snake & Ladder shows the active tile. Ludo counts pieces home.
- Domino and Murlan show the active seat and remaining hand size. Texas Hold’em shows the hand number and stage. The panels receive no card identities.

The renderer skips canvas painting and texture upload for unchanged values. While all score strips are outside the submitted ranges, the callback waits. It reads current scores before the first returning frame. The callback shares the existing render and disposal hooks. Run `npm run test:navigation --prefix webapp -- arenaReadout tonPlayGramArena` to check seat mapping, replay, scoring, cached draws, hidden arenas and cleanup.

## Mobile rendering and input

Texas Hold’em, Murlan, Ludo, Chess, Air Hockey, Pool and Snooker use
`createArenaFramePacer` to retain fractional display intervals across draws.
A return value of zero draws the first frame. A return value of `null` skips
the draw. A long pause discards excess elapsed time. Pool and Snooker run
physics and network updates independently of the drawing cap and use a fresh
clock for each replay.

With ten seconds of synthetic 90 Hz callbacks and a 60 fps cap, the previous
elapsed-time threshold allowed 450 draws and the deadline scheduler allows
600. At 120 Hz with a 90 fps cap the respective counts are 600 and 900.
These counts measure scheduling only. Device frame rates depend on the cost
of each frame.

The arena restores its GPU reflection texture when WebGL returns, preserving
the current game, spectators and any environment replacement made by the host.
Three releases the arena's GL handles during the loss event, before a new
context can receive invalid deletion calls. The canvas pixels, pending logo
decode and CPU geometry survive. In a local Chromium SwiftShader run with
`WEBGL_lose_context`, the Snooker Royal arena kept 240 seats and its score.
After restoring the context and again after disposal, `getError()` returned
`NO_ERROR`. A failed lighting bake leaves the host lighting in place. On a real device,
check glossy rails and pieces before and after a context loss and verify that
the active turn survives. Games that remount on loss retain their own reset
policy.

Ludo claims a board press before OrbitControls and releases the camera on
pointer cancellation, focus loss or page hide. Chess and Four in Row commit
a tap on release. The focused checks run with these commands.

```sh
node --test --test-isolation=none test/arenaFramePacer.node.mjs test/ludoBoardGestures.node.mjs
npm run test:navigation --prefix webapp -- games/shared/tonPlayGramArena games/shared/arena boardPointer fourInRowPointer
```

## Audience attention during play

The optional `focusObject` callback supplies the public object currently visible
on the playing surface. The arena samples its world transform at most once per
24 Hz crowd tick, in the same coordinates as the audience. Each head turns
according to the seat, eye height and one of three easing times. The original
instanced mesh, portrait atlas, applause animation and joint upload are reused.
Hidden and detached objects release the audience's attention. Reduced motion
leaves the spectator poses stationary and skips the callback.

| Game | What the spectators follow |
| --- | --- |
| Air Hockey | Puck |
| Pool Royale and Snooker Royal | Cue ball |
| Texas Hold’em | Active seat marker |
| Murlan Royale and Domino Royal | Played card or domino during placement |
| Chess Battle Royal and Checkers Battle Royal | Last chess piece or checker in motion |
| Four in Row Royal | Falling chip |
| Ludo Battle Royal | Moving token or die |
| Snake & Ladder | Sliding token or first die |

Checkers now shares the fractional frame scheduler. The landing particles
use their starting point and the elapsed fraction of their lifetime, so the
same move on a slow display travels the same distance as on a fast one.

For a local WebGL inspection the shared venue was rendered from a fixed
960 × 648 spectator camera with a separate focus marker at cue-ball height.
Both revisions drew 30 of 240 fans in the near view, with six calls for
the venue. This comparison covers the isolated arena. It does not measure
full-game performance on a phone.
