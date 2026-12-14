# Murlan and Domino seated players

Both games use the Texas character factory and the existing local chess and Quaternius GLBs. The hosts keep their own rules, hit testing, camera controls, cards, tiles and audio. The controller in `webapp/src/pages/Games/shared/tablePlayers.js` owns only the character groups and their pose timelines.

- The scale reference is a 76 cm playing surface and 46 cm cushion. Imported chairs are probed once per layout, including origin and wrapper scale corrections. Limbs solve against the chair frame independent of furniture scale.
- Portrait keeps the local hand at touch size. The camera hides a body in its path. The local Turi model loads on the first view that actually reveals that seat. A missing GLB leaves interaction usable. Domino overhead view hides the actors.
- The motion clock comes from the host. During a play the wrist approaches the selected item, carries it until 48% of the sequence, opens and settles. The item travels to the board, lands at 89% and slides to its final position. Idle poses update at most 24 times a second. Reduced motion leaves the host's basic placement and skips animated gestures.
- Murlan associates an action with the previously rendered hand. A selection change during a throw does not restart the play. Private cards show backs on both faces. Domino displays blank racks and creates pips only for visible or played tiles. A single new remote play takes its outgoing mesh before the snapshot redraw. A full resync snaps to authoritative positions.
- Actor disposal covers the loaded templates, copies and late arrivals. Tile redraw disposes transient geometry, while cached pips and rings survive to shutdown.

## Regression checks

Run `node --test --test-isolation=none test/tablePlayers.node.mjs` with webapp dependencies installed. This parses the actual four skeletons, substitutes empty textures for Node, and checks chair fitting, hand contact, landing, return, delayed loads, camera visibility, reduced motion, online snapshot selection and disposal.

For visual QA, watch a deal, a multi-card play, a pass and the next trick in Murlan. In Domino watch a draw, an end placement and a double. Change chair style and camera, then remount each game. On a phone confirm the front hand remains touchable and the scoreboard remains legible. The gestures are procedural two-bone IK with finger curls. They do not include per-finger collision constraints.

Domino maps the local seat to the front without changing network indices. A two-player match places the other player opposite. Badges, tile coordinates, the active seat focus and the winner marker use that same rotation. Changing chair finishes leaves loaded players and active poses in place. The seated camera now keeps the local rack below the board, widens the shot for narrow displays, and restores the framing on rotation. Pinch and wheel changes update the locked eye position.

Run `node --test --test-isolation=none test/dominoSeatCamera.node.mjs test/tablePlayers.node.mjs` to check the projected local hand and far seat at 360×800, 390×844, 430×932 and 844×390 in addition to the rig checks.

## Hand and draw interactions

Murlan projects the local 3D cards into a fan that follows the camera. The fan leaves space for the action buttons and safe area. The first card in a stroke determines whether the stroke adds or removes cards. The hit test uses the projected corners of each card. Only cards a player can see have their printed faces rasterised. The cards travel from their actual poses to the felt when played.

Domino draws reference the tile object through the opening shuffle. The current mesh is rebound on each rack layout so a camera or chair change doesn't duplicate a tile. The starting tile has no hand animation. During a draw the opponent's wrist moves to receive the tile, which stays private. The placement markers resolve taps on their child meshes to the parent carrying the side. The controls lock while a play, draw or pass is settling. The player can deselect a tile by tapping it again.

Run `node --test --test-isolation=none test/tableHand.node.mjs test/tablePlayers.node.mjs` to exercise the rigs, touch gestures, drawing and projection. The checks include 360×800, 390×844, 430×932 and 844×390 views, two camera rotations and hand sizes from one to eighteen.

## Choosing a move without aiming at a small mesh

Murlan exposes the active player's `Hand` and `Hint` once the local 3D fan has settled. Open Hand for individually labelled card buttons. Press Space to toggle a focused card and Escape to return to the Hand button. Hint selects a legal combination without playing it. Repeat to cycle through alternatives, then press Play to commit. Opponents use the same move generator and must include the announced opening spade. The generator enumerates same-rank groups and consecutive rank runs directly. The optional five-card rules also enumerate five-card hands. The tests compare the ordered results against exhaustive enumeration.

In Domino, tap a tile and then a highlighted end. The native tile picker and end buttons are an alternative input to the same 3D move. Disabled picker entries have no matching end. Controls show the remaining stock. Draw is available only with no match and at least one tile in stock. It stops on the first playable tile. Pass becomes available when there is no match and no stock. These checks apply in the local runtime. Online validation on the server is unchanged.

A Domino tap commits only on release over the original object. A camera drag, second finger, interruption or changed tile invalidates the pending tap. Verify two-finger zoom on both camera views and confirm that lifting one finger keeps the other available for camera movement.

Run `node --test --test-isolation=none test/murlan.test.js test/tableHand.node.mjs test/dominoSeatCamera.node.mjs` and `npm run test:navigation --prefix webapp -- MurlanPlayAssist gameTextChat TexasSurface --maxWorkers=1 --minWorkers=1` for the rule, input and accessibility regressions.
