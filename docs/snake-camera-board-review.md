# Snake & Ladder board and camera

The active scene is `webapp/src/components/SnakeBoard3D.jsx`. Its reference scale comes from the shared player rig at a standing height of 1.78 m.

## Table and board

- The 1.39 m table has a flush felt surface 76 cm above the arena floor. Chairs have 56 × 54 cm seats at 46 cm, with 48 cm backs. The local chair is available immediately. A selected imported chair or table replaces its local counterpart after loading.
- The square pyramid measures about 59 cm across its base. Its underside rests on the playing surface. Each rising tread extends down to the supporting level without changing the 50 positions used by the game rules.
- Reserve pieces sit beside each player's die lane. They use the table's surface height independently of the board scale. Pieces shrink when sharing a tile, then return to normal size when alone.
- The die keeps its original world size and release geometry through inverse scaling. The landing height remains half the die body plus 0.002 world units above the table. Bounding boxes include the decorative pips.
- The seated camera retains the 78° lens and 0.12 world unit eye lift. The overhead view fits the four die lanes using the narrower viewport dimension and preserves manual zoom across resize.

## Verification

Run `npm run test:snake --prefix webapp -- --maxWorkers=1 --minWorkers=1` and `node --test test/snake*node.mjs`. Geometry checks use Three.js meshes, the default felt outline, actual Turi and opponent rigs, and portrait camera projections. Imported furniture may have different cushion profiles. Check unusual models visually before treating the bounding-box fit as exact.
