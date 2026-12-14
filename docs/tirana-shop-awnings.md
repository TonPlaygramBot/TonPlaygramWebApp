# Café and restaurant awnings in Tirana 27 and Racing

The shared street layer keeps its existing shop and terrace positions. Nearby, a folded, stitched canopy with a bound scalloped hem, wall cassette, front rail and two jointed arms takes the place of the flat fabric boxes. Each frontage has a stable colour and pattern. The shader adds seams and a fine woven texture that fades when the threads would be smaller than a pixel. Both faces catch the existing street lighting. There are no new lights, textures, external requests or collision objects.

## Coverage

The retained source catalogues give the following counts before route, active-site, streaming and visibility checks. Each source ID occurs once.

| Existing frontage | Treatment | Candidates |
| --- | --- | ---: |
| Dedicated neighbourhood café GLB | Shaped canvas over the existing steel rails | 633 |
| Full-depth shops, including the reviewed Mon Chéri | Replace the projecting cloth, front edge, supports and applied seam strips together | 157 |
| Shallow commercial frontages | Folded wall cassette within the existing front trim | 237 |
| Arterial and local shops | Compact roll under the existing fascia | 125 |
| Total | 250 distinct street names recorded | 1,152 |

The positions and business tags come from the repository's map by [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The fabric, geometry, colours and folds are original visual interpretations. They do not establish current occupancy, canopy dimensions or permits.

The September 2025 reference already recorded in `outdoorCafeCore.mjs` keeps the plum cover at Mon Chéri on Rruga Abdyl Frashëri, its 3.35 m maximum width and its 0.88 m mounting envelope. The two optional specialist sites use the same batch. Motta Garden keeps each previously cleared span with its pale cover and supporting posts. Vila 52 retains its striped two-sided pergola. Both wings switch together. These two sites are outside the table. The independent Bar West terrace, rigid roofs, signage, doors and furniture retain their original owners.

## Runtime limits

The primary shop batch can admit 24 spans within 83 m or eight within 38 m on battery. A rejected span falls back to the original shop parts. Original decorative strips stay with the original fabric so the two sets never overlap. The Blender kit has its own shared batch of 48 slots, matching its existing 48-site selection or 24 on battery. The loader checks the original mesh contract before splitting the red fascia from its cloth boxes. The frame remains on the original material. Its free tips finish behind the new hem.

Each span has 372 triangles. At full allocation the two batches add at most 26,784 triangles in normal mode or 11,904 on battery, before deducting the replaced boxes. Both reuse a single material per batch and update only the occupied buffer ranges. These are rendering budgets. Mobile FPS was not measured.

## Checks

`ShopAwnings.navigation.test.ts` checks the source counts, reviewed dimensions, owner exclusions, pergola admission, GLB geometry, rotated transforms, capacity and disposal. The local Chromium comparison uses three isolated mapped shopfronts and a fourth shop using the original café GLB. The settings show the fronts in daylight without neighbouring buildings, pedestrians or traffic.

The previous Motta Garden regression expected three groups with one conical parasol each. Running that test against the unchanged source models in the base revision returned five entries in each game. Four table groups at offsets −3.22, −1.07, 1.07 and 3.22 m share an 8.54 m fabric roof. The updated regression checks the exact IDs, positions, seats, posts and awning, retains the street and course checks, and verifies that blocking one inner seat splits the fabric into two spans.
