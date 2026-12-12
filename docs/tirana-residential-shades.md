# Window shades and clay roof detail in Tirana 27 and Racing

Both games stream the same [residential yards](tirana-residential-street-pass.md). The entrance pass already knew the exact position of the two windows beside each fitted door. It now passes those coordinates to the nearby garden geometry so curtains, transoms, shade boxes and sunshades follow the actual window openings. A shaded cornice and limewashed corners finish the street face where there is room.

| Near detail on the shared map | Eligible fronts |
| --- | ---: |
| Paired painted shutters with hinges and louvres | 2,222 |
| Striped canvas awnings with a valance and end panels | 1,029 |
| Partially lowered roller blinds | 1,262 |
| Total fitted fronts with two window openings each | 4,513 |

The counts come from matching each gated row of `residentialYardData.mjs` to its building in `WORLD`, calling `paintEntrance` at near detail and counting the variants returned by `appendWindowFront`. Track exclusions, camera distance and streaming affect which details appear together. The fitted fronts include 61 buildings explicitly marked residential and 4,452 generic low-rise shells. Their finishes are original procedural artwork. Individual house colours and designs are estimates. Source map geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

The existing door exclusions still protect authored houses and mapped businesses. Screens stay inside their frontage and leave the gate approach clear. They use up to 144 triangles per eligible front in the cell's existing double-sided garden batch. The clay roof texture now has curved channels and overlap shadows. Near views add 20 triangles to each of the 3,312 eligible roofs in the existing roof mesh for raised ridge and hip caps. Distant cells omit the caps and window detail. No additional lights, material downloads, collision shapes or changes to source footprints are involved.

## Checks

Run from the repository root.

```sh
node --test test/tiranaResidentialScreens.test.mjs test/tiranaYardEntrance.test.mjs test/tiranaResidentialYardGarden.test.mjs test/tiranaResidentialYardStreaming.test.cjs test/tiranaNeighbourhoodRoofs.test.cjs
```

For visual comparisons face the entrance from the street at Rruga Xhebrahimet (world X 1474.705, Z 2792.335) or Rruga Abdurrahim Buza (X 148.82, Z −1774.56). Use the same daylight and wait for the near cell to load. Check both the open gate and window placement, then raise the camera to inspect the roofs.
