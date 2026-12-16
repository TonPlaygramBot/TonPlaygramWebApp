# Tirana 112 · Glass and street elevations

## What the photos support

The [corridor survey](tirana-corridor-levels.md) and [avenue survey](tirana-avenue-levels.md)
link each footprint to two dated Panoramax frames. The references are
from February and March 2026. The geometry is authored in the game.
Dimensions, colours and spacing are approximate. The views cannot establish
the current occupancy, unseen sides of a building or the layout of a room.

| Street | OSM way | Visible changes |
| --- | --- | --- |
| Ali Demi | 1280989534 | Both sides of the corner, dark window frames, pink parapets and orange reveals |
| Zhan d’Ark | 449530204 | Yellow street wall, glazed intermediate band and six balcony rows |
| Jolanda Koçi | 1170399860 | Orange brick and pale sections above the shops on two faces |
| Near Artan Lenja | 1178662349 | Three dark bands alongside the pale stair volume |
| Sulejman Delvina | 1177347031 | Projecting balconies, coloured infill and shade |
| Kristo Nakuçi | 730235648 | Shallow cornice and paired shades above the commercial level |
| Selim Brahja | 459234223 | Four white balustrades fitted to the existing house kit |
| Selim Brahja | 480743939 | Pale return balcony, metal rail and grey gable |

Both game maps keep the same footprint and source tags. The two Selim
Brahja houses have separate roof and balcony paths. The roof peak is
excluded from the number of storeys. The new parts do not add colliders.

## Close windows

The existing glass shader traces the viewing direction in a small box
behind each opening. The hit point changes the brightness of the sides,
floor and back wall. The existing curtain, frame and night lighting still
use a stable per-window key. This is an artistic interior. No photographs,
room meshes, new texture downloads or individual lights are required.

The effect fades as a pane becomes small on screen. Selected openings in
the close street-elevation geometry now emit quads into the existing glass
batch. Trim and closed panels stay opaque. Balconies use the existing trim
batch, which can add a draw in a cell that previously had no trim.

## Coverage check

Using the ordinary mapped set from `exteriorRevisions.navigation.test.ts`,
construct `MappedBuildingCells(mapped, wall, glass, true, false, true)`.
Build each bucket's buildings individually with `build([building], true, true)`.
Count each group of four glass vertices with a nonzero `cityBay` once
and dispose each temporary geometry. This counts eligibility for close
shading. Distance, projected size and visibility still control the effect.

| Measure | Count |
| --- | ---: |
| Ordinary mapped shells tested | 32,521 |
| Shells with at least one coded opening | 28,405 |
| Coded openings, including 9,228 at street level | 451,398 |
| Openings retaining their plain glass material | 111,858 |
| Cells with a coded opening | 886 of 911 |

The larger height audit covers 34,090 input buildings. It retains 28,636
unresolved one-storey placeholders. A generic window style provides no
evidence about the number of floors. The eight new height corrections
add 25 visible storeys. Recompiling the residential yard layer produced
a byte-identical file for 5,736 yards.
