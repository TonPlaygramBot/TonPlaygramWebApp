# Ground-floor finishes in Tirana 27 and Racing

The shared neighbourhood material now lights the raised trim on existing
street-facing, three-course stone skirts. Its grooves follow the half-block
offset of the painted mortar. The window returns, lower sill, coping over the
skirt and band at the first slab use the same bay coordinates as the paint.
On the two single-storey shutter styles, the shallow louvres follow the
existing slats and stay inside their painted leaves. Both finishes shade the
foot of the wall and the edge of its window recesses.

The existing directional light projects a soft shadow on the masonry below
the sill. The underside is at 0.052 bay units below single-storey glass and
0.075 below multi-storey glass. The single-tier profile has no slab above it.
Ambient light and room emission remain outside the sun shadow calculation.

## Ownership and street clearance

- The existing [single-tier](tirana-low-rise-facades.md) and
  [ground-floor](tirana-ground-floor-windows.md) masks select the openings.
  The new treatment additionally requires ordinary plaster on an anonymous
  shell, its loaded colour and surface-response pair, and the city sky.
- The material reuses the wall gradient. It does not move a vertex or grow
  the footprint into the pavement. Door openings, panes, separately owned
  ground floors and reviewed paint are outside this pass.
- Economy mode skips the additional height and shade. Detail fades with
  distance and pixel footprint. The maximum new height used to shade the
  sill is 36 mm, with no displacement, texture reads, lights or new draws.
  The high-detail path does add fragment operations.

The existing licensed city scans and OpenStreetMap-derived footprints are
reused. The finishes are original visual approximations. They do not record
the state of an individual property or indicate a new street survey.

## Visual checks

At 736 × 516, Chromium with software WebGL rendered the same mapped shells,
pane layers, lighting and camera before and after this change against
`899ff1d1`. The licensed texture pairs were ready in each capture.

| Existing source | Rendered profile | Draw calls before and after | Triangles before and after |
| --- | --- | ---: | ---: |
| [Relation 17279919](https://www.openstreetmap.org/relation/17279919), part 3 | Single tier, existing estimated height | 3 | 152 |
| [Way 55972698](https://www.openstreetmap.org/way/55972698) | Three mapped levels | 3 | 188 |

Street and close views changed in both examples. The two economy-mode
image pairs remained pixel-identical. These isolated renders measure
neither full-scene frame time nor device performance.
