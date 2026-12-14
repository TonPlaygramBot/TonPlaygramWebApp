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
