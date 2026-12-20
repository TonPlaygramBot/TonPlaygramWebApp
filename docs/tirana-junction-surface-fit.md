# Side street joins in Tirana 27 and Racing Streets

The shared urban road cells used to draw the narrow side street up to the
centreline of a wider through street. Both surfaces sat at the same depth.
As the viewer moved, fragments from both materials could flicker across
the junction. The raised sidewalk cutouts already followed the road union.

Each streamed district now finds shared, at-grade OSM endpoints with three or
four arms. The two wider, equal-width arms must continue the same way or have a
common street name and class. For the narrower, transverse approach, the renderer
subtracts only the part covered by the two through-road polygons. The polygons
include the existing bend corrections. Intersection vertices keep the original
material and lateral projection. The district generator yields as it indexes
roads and checks nodes. There is no additional render layer.

Legacy records without node IDs, equal-width joins, grade changes, junctions
requiring a neighbouring district, and ambiguous branches retain their current
surfaces. This pass leaves footways, paint, routing, collisions and the initial
temporary loading surface unchanged.

## Checks

Run `node --test test/tiranaDistrictStartup.test.cjs` to check ray hits on
both sides of a join and subtract the rendered masks across the shipped map.
The source is the project's existing WORLD road data, © OpenStreetMap
contributors, [ODbL](https://www.openstreetmap.org/copyright). The audit
describes the meshes and does not measure real street widths.

- 99,544 source road and path records across 80 render districts.
- 4,279 side segments trimmed in 75 districts, including 47 at both ends.
- On those approaches 55,702.87 m² of duplicate projected area fell below
  0.0001 m² total in source coordinates. The remaining area of each branch
  matched the original area outside both masks to 0.00001 m².
- Across the affected segments, 27,948 triangles became 46,497 and 36,452
  vertices became 53,075. These are totals across the map. No new textures,
  shaders or vehicle physics were introduced.

Matched isolated Chromium WebGL captures used the local road and pavement
cells with the same daylight and camera, at 1024 × 692. Draw calls in these
specific views stayed at five on Rruga Panajot Pano (node 2456089327), four on
Rruga Jusuf Gërvalla (1949312505), and three at Rruga Bule Naipi and Rruga Ilmi
Kolgjegja (4681969514). This check excludes other city layers and mobile FPS.
