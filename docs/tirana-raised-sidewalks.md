# Raised sidewalks in Tirana 27 and Racing

The shared renderer used to place every nearby pavement at 0.075 m, below
the 0.09 m asphalt. It drew joints along some roads but had no exposed
edge between the surfaces. Nearby attached sidewalks now use the street
layout's existing 0.23 m level. The normal rise from the asphalt is 14 cm.
The 2 cm clearance in the clipping mask accommodates the bevel at the top
of the curb. The face continues down to the road and the back edge closes
against the terrain. No new road, collision barrier or routing rule is
introduced.

## Extent and evidence

The existing map and pavement material rules identify 32,713 candidate
segments and 63,007 candidate sides in 76 districts before intersection
and water clipping. These are rendering estimates from the project's
OpenStreetMap data (© OpenStreetMap contributors, ODbL 1.0). They are
not surveyed sidewalk lengths. The renderer retains the existing
side filters, street and surface classifications, the Shallvaret width
correction and exclusions at Brryli and Elbasanit. The separate walkways,
untiled shoulders, steps, bridges and tunnels retain their existing levels.

Crossing approaches use the clipped street's actual position relative to
tagged walking crossings, signal crossing beds and the retained boulevard
zebras. The inferred 0.95 m transition lowers a lip to 0.115 m, leaving
2.5 cm above the asphalt at the crossing. The profile refines the local
mesh before changing its height, so even a short drop within a long road
segment is visible. Existing terrain is retained in the vertex heights.
The city elevation field remains a single shader adjustment.

## Streaming and checks

Only the existing 240 m close paving cells have this detail. Each cell
builds one merged mesh using the existing PBR textures. An edge table
cancels internal triangle pairs. No curb spans a tile seam. The side
geometry uses material code 31, with joints at the same 96 cm spacing
as the upper blocks. The existing top profile still occupies codes 32
through 63. `raisedPavingAt(x,z)` exposes the visible cell geometry
for visual contact with that surface. Remote, hidden and unloaded cells
return no geometry.

`sidewalkLevels.test.ts` checks a sloping approach, bevel orientation,
water-independent street cuts, side filtering, map coverage and the
merged central boulevard cell at grid coordinate (0, 1). The street
startup and hillside tests continue to check the original road and
explicit path heights. The coverage and ray tests do not measure frame
rate on a phone.

## Kerb finish and sloping approaches

The first component of `corridorMaterial` is still 31 on a curb face.
The second carries the local rise above the asphalt in millimetres,
from 25 at a dropped lip to 140 on a regular run. The height is taken
before world elevation and interpolated when an overlapping edge is
trimmed. Subtracting the existing vertical UV depth gives the distance
to the foot of the curb. Contact shading and mineral deposits use this
distance, so their lower edge follows the slope. No extra attribute,
mesh, texture request or per-frame terrain query is needed.

On the top, both long joints at 195 and 352 mm have normal relief.
The slope is mirrored on the opposite sidewalk. Close paving blocks
have rounded mortar corners and use the existing scan with the old
underlying grid normal suppressed. The close scan still uses the existing
quality tiers. These finishes are art direction for the mapped surfaces.
They do not establish a new survey of individual pavement materials.
