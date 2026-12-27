# Residential gates and railings in Tirana 27 and Racing

The shared `ResidentialYards` layer uses `paintYard` and `yardMaterial` for its instanced boundary panels. The existing [residential gate plan](tirana-residential-gates.md) supplies the locations and opening widths. The metalwork is original scenery on those estimated yards. Source geometry is derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. These details do not establish actual property lines or gate designs.

Each of the 4,532 secondary pedestrian doors in the base pack now has a spindle connecting its case to the return lever. The clear space under the lever is 51.5 mm. The outer face stays 144 mm from the wall centre, inside the existing coping. Both door orientations keep the lever pointing into the closed panel. The driveway opening, wall axis and far geometry stay fixed.

The 5,736 driveways receive lower lamp castings, pressed kick plates, hinge trim and four sections of slotted drain grille. The repeated grille slots, fasteners and picket rings use the existing material and fade with the projected pixel footprint. The iron entrance bays also have raised collars below the finials. Removing four redundant crosspieces from each drain frees the instances for this hardware. No new draw, texture or light is needed.

## Coverage check

Counts cover all 15,696 base rows (240,792 m), before terrain splitting, race exclusions and camera streaming. The separate compact entrance mesh is unchanged. Totals are generated boxes across the dataset, never the number drawn in one frame.

| Base pack | 899ff1d1 | Revised |
| --- | ---: | ---: |
| Near boxes | 1,313,216 | 1,311,751 |
| Near boxes per 10 m | 54.54 | 54.48 |
| Distant boxes | 106,476 | 106,476 |
| Distant boxes per 10 m | 4.42 | 4.42 |

Run the gate, handle, terrain and placement checks from the repository root.

```sh
node --test --test-isolation=none test/tiranaDrivewayHardware.test.mjs test/tiranaResidentialGates.test.mjs test/tiranaResidentialYardArt.test.mjs test/tiranaResidentialYardGarden.test.mjs test/tiranaYardGateArt.test.mjs test/tiranaYardGrade.test.mjs test/tiranaYardTrim.test.mjs
```
