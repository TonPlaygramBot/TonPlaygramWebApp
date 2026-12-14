# Snake & Ladder board and camera

The active scene is `webapp/src/components/SnakeBoard3D.jsx`. Its reference scale comes from the shared player rig at a standing height of 1.78 m.

## Table and board

- The 1.39 m table has a flush felt surface 76 cm above the arena floor. Chairs have 56 × 54 cm seats at 46 cm, with 48 cm backs. The local chair is available immediately. A selected imported chair or table replaces its local counterpart after loading.
- The square pyramid measures about 64 cm across its base. Its underside rests on the playing surface. Each rising tread extends down to the supporting level without changing the 50 positions used by the game rules.
- Reserve pieces sit beside each player's die lane. They use the table's surface height independently of the board scale. Pieces shrink when sharing a tile, then return to normal size when alone.
- The die keeps its original world size and release geometry through inverse scaling. The landing height remains half the die body plus 0.002 world units above the table. Bounding boxes include the decorative pips.
- The seated camera uses a 78° lens with a 0.18 world unit eye lift. The overhead view fits the four die lanes using the narrower viewport dimension and preserves manual zoom across resize.

## Die ownership and presentation

In `/games/snake?ai=3`, roll from the lower seat. Each person now picks up the single die in front of their own chair and rolls inward into a short lane on the felt. The die rotates onto the resolved face. Its vertical support follows the rotating cube, including when it lands on an edge. A number appears above the die during the read, alongside the existing turn-panel pips. The arena LED also displays the result.

The release sound is scheduled 1,040 ms after the start. The die settles at 2,140 ms and the result stays in place for 750 ms before movement. The turn resolves after the token moves and any board effects finish. A new owner receives the die over 560 ms with a soft arrival sound. The pass follows an arc outside the pyramid and preserves the upper face. With reduced motion, the owner changes at the halfway point without the sweep. The local clock starts after the pass.

Local turns use the game’s reverse order. A six or a bonus that preserves ownership skips the pass. Online the confirmed turn or state snapshot determines the destination after remapping the seats to the local view. A predicted receiver is only a hint. Back-to-back server rolls wait for the handoff, and duplicate turn updates do not replay it. The turn panel and die tap stay locked until the receiver gets the die.

## Reading the pyramid

Tap a square in either camera view to see its number, its occupants and any route or reward. Both ends of a jump light up together. Tap the same tile again to clear it. The preview also clears after 3.6 seconds or when the turn, camera or move changes. Moving the camera and pinching to zoom leave the game state untouched.

A green upward triangle marks a climb, a red downward triangle marks a slide, and a gold die marks a single-use bonus. The existing label textures carry these symbols. Spending a bonus updates its texture in place. Online play uses the room's rewards, even if there are none. A late HTTP response cannot put a spent reward back on the board after a live update.

The route readout also appears automatically while a pawn rides a snake or ladder. Pawn travel follows distance along the visible curve, with a smooth lift and landing. The height of an entry hop depends on the distance from the player's chair. Reduced motion keeps the short transition without the arc or climbing motion.

## Verification

Run `npm run test:snake --prefix webapp -- --maxWorkers=1 --minWorkers=1` and `node --test test/snake*node.mjs`. Geometry checks use Three.js meshes, the default felt outline, actual Turi and opponent rigs, and portrait camera projections. Imported furniture may have different cushion profiles. Check unusual models visually before treating the bounding-box fit as exact.
