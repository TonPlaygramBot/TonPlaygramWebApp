# Side street joins in Tirana 27 and Racing Streets

A branch surface could extend to the middle of a through street at the
same depth as its asphalt. Concrete, paving and compacted earth then
flickered across the asphalt as the camera moved. The existing raised
sidewalk cutouts already followed the road union.

## Which joins can be trimmed?

The renderer checks exact, at-grade OpenStreetMap (OSM) endpoints within
each streamed district. It subtracts only the overlap between a transverse
branch and the two polygons continuing through the junction. The polygons
include the existing bend corrections.

- At a three- or four-arm junction with a **narrower branch**, the two
  wider, equal-width arms must continue the same way or have a common
  street name and class.
- With **three arms of equal width**, the through arms must be consecutive
  sections of the same mapped way and already share a verified bend cap.
  A separate way must end at that node. A segment serving as a through
  arm cannot be trimmed by another equal-width way at its other end.
  This prevents a cycle of cuts on very short links.

Without a unique owner, such as at an equal-width four-way crossing, the
existing surfaces stay in place. The same applies to grade changes, missing
node IDs and joins that require loading a neighbouring district. Footways,
paint, routing, collisions and the temporary loading surface are unchanged.

## Rendering

Where the two through sections meet along the same edge, split each affected
triangle at that edge first. Each part needs only the other three edges of its
corresponding section. This avoids cutting fragments with the continuation
of an almost parallel line. Other junctions use the original polygon subtraction.
The streamed job yields during indexing and node checks. Material IDs, lateral
projection and indexed batches stay shared. There is no additional render layer.

### Kerb closure

The curb batch indexes the edges of clipped pavement triangles. When two
vertices round to the same key, the collapsed triangle can cancel an exterior
edge with its own return edge. Skipping it before edge counting restores the
3.08 m face opposite Rruga Sejdi Avdia. The existing 20 mm road-mask
allowance at turns and the crossing ramps are unchanged.

## Checks

Run `node --test test/tiranaDistrictStartup.test.cjs` for ray checks, reversed
source direction, short links, rejected cases and the citywide geometry audit.
The counters use the existing WORLD road data, © OpenStreetMap contributors,
[ODbL](https://www.openstreetmap.org/copyright). Areas measure projected
duplicate faces in the game, not surveyed streets.

- The original narrow-branch pass covered 4,279 segments in 75 districts
  and removed 55,702.87 m² of overlap.
- The equal-width pass covers 3,147 additional T junctions on 3,063
  segments in 74 districts, removing another 52,487.99 m². Of those
  segments, 84 meet two equal-width junctions and 21 already had a
  narrow-branch correction at their opposite end.
- Together the passes cover 7,321 distinct segments in 76 of 80 districts
  across 99,544 source road and path records. The analytical area of each
  branch matches the original footprint outside its masks within 0.00001 m².
  Total residual intersection with the selected masks is below 0.0001 m².
- On the same 7,321 segments, the previous build used 89,803 triangles and
  95,229 vertices. The new build uses 101,679 triangles and 106,419 vertices.
  The upload check removes 20 fragments totalling under 0.001 m² that
  collapse or reverse in Float32. All remaining triangles face up.

Matched Chromium WebGL captures used isolated local road and pavement cells
with identical daylight and camera at 1024 × 692. Draw calls stayed at four
for each of these views. This check excludes other city layers and mobile FPS.

| Through street | Branch | OSM node | Triangles before / after |
| --- | --- | --- | --- |
| Rruga Pjetër Budi | Rruga Sejdi Avdia | 565502968 | 948 / 960 |
| Rruga Kokonozeve | Rruga Dhori Guri | 6735777262 | 2,532 / 2,525 |
| Rruga Halim Xhelo | Rruga Vesel Isuf Pira | 1844091294 | 1,184 / 1,189 |

The earlier comparison covered Rruga Panajot Pano (2456089327), Rruga
Jusuf Gërvalla (1949312505) and Rruga Bule Naipi at Rruga Ilmi Kolgjegja
(4681969514). Their draw counts stayed at five, four and three respectively.
