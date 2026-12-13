# Muzeu Historik Kombëtar

Tirana 27 and Racing share the existing National History Museum model and
`NativeLandmarkLayer`. The source location remains 41.32944, 19.8174. This is
the [mapped site centre](https://mapcarta.com/35570648) used in the game.
The map still lacks an unambiguous replacement footprint for this structure.
The heading, wing dimensions and individual openings are artistic estimates.

## Visual sources

The building interpretation follows the archived architectural observations
in [the FPS city notes](tirana-fps-city.md) and [the central square
notes](tirana-skenderbej-square-exterior.md). These describe the pale wings,
six piers, ochre art panel and recessed glazing. The project records the
[municipal museum entry](https://tirana.al/en/points-of-interest/museums/national-historical-museum)
and the [EU4Culture restoration account, 17 May 2023](https://eu4culture.al/restored-albanias-iconic-mosaic-regains-its-original-shine-on-tiranas-main-square/)
as public references. Current construction conditions, reopening dates and
public access have not been inferred from those sources.

The mountain and river relief is original art created for the game. Its
terraced houses, split textile border and red sun do not reproduce the
museum's figurative mosaic. The inscription uses hand-drawn linear capitals.
No reference photograph or external image is loaded.

## Geometry and rendering

The four wings keep the original central courtyard and the six original
pier centres. The steps, shaded soffit, paired entrance handles and framed
glass sit along the retained south-facing frontage. Narrow stone returns
frame three rows of glazing on the side and rear elevations.

| Level | Triangles | Draws | Bounds in local metres |
| --- | ---: | ---: | --- |
| Near | 5,014 | 5 | X ±47, Y 0 to 18.625, Z −30.5 to 35.25 |
| Distant | 288 | 5 | X ±47, Y 0 to 18.625, Z −30.5 to 33.5 |

The Three.js renderer shares one 256 × 256 tile across the near batches,
with separate physical scales for stone slabs and tesserae. A single
752 × 160 projection of the actual south-facing triangles preserves the
artwork and lettering when the battery profile switches to the distant
mesh. Both textures are generated at scene construction and released with
the layer. The GLB exporter retains its existing texture-free geometry and
five base materials. Runtime palette variation and the distant projection
are renderer-specific.

Run `node --test --test-isolation=none test/tiranaMuseumArchitecture.test.mjs test/tiranaNativeLandmarks.test.mjs`
for material, stone, glass, entry depth, obstacle alignment, LOD, disposal,
determinism, normal and GLB checks.
