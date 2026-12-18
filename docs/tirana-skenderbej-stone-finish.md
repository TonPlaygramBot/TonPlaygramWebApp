# Skënderbej Square: stone finish
Update only the existing authored plaza overlay in the opted-in Tirana 27
renderer. The existing atlas's broad stripes are subdued and fine stone
grain is generated once on the same-size canvas. A shallow linear colour
field across the existing vertices gives a broad cooler-to-warmer range.
The joints, normal, roughness, shadows, shape, heights and UV mapping are
unchanged. Other modes that use the retained base surface, and other games,
keep their original renderer path. No imagery is downloaded for this look.

The [built plaza's designers, 51N4E](https://51n4e.com/programmes/open-public-structures/)
describe regional stone grades assembled in a colour gradient. The
[official built gallery](https://51n4e.com/projects/skanderbeg-square/) and
[Cruiser21's September 2024 photograph](https://commons.wikimedia.org/wiki/File:Plac_Skaderberga_(wrzesie%C5%84_2024).jpg)
inform the appearance. The gradient direction and RGB values are authored,
not a surveyed stone-placement map. No photo pixels were used.

Seven focused tests pass on mapped plaza geometry, material scope and
the base-paving bypass. A 390×844 portrait WebGL scene
(351×759 Battery drawing buffer, fixed ground-level camera x=17/y=2/z=37)
used the original shader inputs then swapped only the opted-in colour field
and atlas finish. Both frames had 303 draws / 687,077 triangles, zero GL
and page errors and no missing requests. The 104,512 pixels that changed
by more than two levels were confined to the visible paving, not the sky
or surrounding buildings. Not a phone FPS or full gameplay benchmark.

### Atlas lifetime and portrait verification

The square-only finish paints its deterministic atlas once per document and
reuses the immutable canvas across scene restarts. Each scene still owns and
disposes a distinct Three.js texture and GPU source. The stock texture path is
unchanged. The finished atlas retains one 1024×1024 canvas per document where
used (about 4 MiB of uncompressed RGBA pixels, excluding browser/GPU overhead).
Cold document entry still pays to paint the atlas once.

In an isolated 390×844 Chromium 131 WebGL test using the actual painter and
material settings, fresh and restarted textures matched the uncached atlas
byte-for-byte and matched all rendered pixels. All three clean renderer
lifecycles used one draw/four triangles and zero GL errors. The one observed
creation time was 75.6 ms uncached, 76.3 ms first use, and beneath timer
resolution on reuse. These are isolated desktop headless measurements, not
full Career or BR timings, Android/Telegram profiling, or an FPS claim.
