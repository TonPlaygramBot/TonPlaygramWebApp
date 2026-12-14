# Tirana 27 and Racing rendering review

This review uses the shared city from 94e1bc7 as the baseline. The same street
and building layers serve several clients. Changes to the city are documented
in the [footprint review](tirana-footprint-review.md), [street markings](tirana-road-paint.md)
and [shopfront checks](tirana-nine-storey-shopfronts.md). The [arena notes](tonplaygram-arena.md)
cover the separate changes to 12 table games.

## Asset ownership and graphics

* Both Tirana clients decode the same central archive. They assemble the
  connected road graph once, then give each client independent graph arrays,
  building lists and road lists. The raw source records are treated as immutable.
  The integration test pins the archive, all 99,544 road records, the directed
  graph and the seam aliases to their previous values.
* GLB requests use a shared three-transfer queue. A visible model can move ahead
  of a queued preload. Scene cancellation releases its subscription and keeps
  other consumers live. Decoded GLTF scenes and skeletons remain local.
* The garage starts with the selected detailed model and the lightweight grid.
  The close model streams when a different kart is selected. An unavailable
  stock LOD can use the same full model. A swap keeps the live driver, suspension
  and impact history. Cockpit geometry is prepared on entry.
* City material owners share image sources and keep independent transforms.
  Colour maps retain oblique detail. The shadow anchor follows the actual
  daylight direction, snaps to the shadow texel grid and updates on camera cuts.
  Manual High permits up to 2.5× pixel density subject to the city pixel cap.
  Racing Auto recovers detail and resolution after sustained headroom. Resting
  presentation can skip draws without changing simulation or input timing.

## Measurements on 14 December 2026

| Local measurement | Baseline | Updated |
| --- | ---: | ---: |
| Median combined import, two world modules | 7,684 ms | 3,894 ms |
| Retained JS heap after both imports and GC | 215 MB | 149 MB |
| Apex startup asset requests | 22 | 15 |
| Apex startup asset body bytes | 21,474,375 | 17,647,647 |
| Distant shell attributes and indices, 720 buildings | 2,688,054 B | 1,359,288 B |
| Distant shell triangles in those models | 16,906 | 16,906 |
| Shell submissions summed across 72 camera views | 229 | 209 |
| Shell triangles summed across 72 camera views | 444,135 | 402,277 |
| Active textures in the boulevard view | 104 | 91 |
| Median boulevard CPU update, drawing excluded | 12.4 ms | 9.0 ms |
| Median boulevard draw calls | 707 | 721 |
| Median boulevard submitted triangles | 1,180,597 | 1,209,795 |

Run `node --expose-gc webapp/scripts/tirana/measureCityLoad.mjs` in a fresh
process for each import sample. Four processes per version ran in alternating
order under Node 24.22.3. The baseline used a loader for the original sources.
Total import times ranged from 5,671 to 13,995 ms and from 2,828 to 5,094 ms
respectively. These timings include parsing and routing, exclude network and
graphics, and vary with other work on the host.

The shell sample includes the first 720 buildings ordered by ID with the first
point in either of two 960 m squares east and west of the centre. Grouping
nearby shells improves rejection across the sample. A particular view can
still intersect more groups. The boulevard comparison also includes street
objects and district streaming, so it cannot isolate any one layer.

For the browser checks, Chromium used software WebGL with local assets, a
390 × 844 viewport, DPR 1 and no traffic or player simulation. The camera near
the Pyramid looked from (104.89, 2.6, 598.52) towards (99.17, 0.44, 568)
relative to ground. City High used a 63° field of view, a 3,600 m far plane and
fixed daylight. Each run sampled 80 scene updates without drawing followed by
12 synchronized frames. Both returned WebGL error code 0. Median synchronized
frame time was 12,964 ms before and 5,682 ms after on SwiftShader, with a
one-pixel readback on every frame. The first draw took 29.7 s and 32.1 s.
The Apex load promise took 14.6 s and 16.4 s. The smaller transfer and retained
heap are measurable, while these single runs under varying CPU load do not
establish a faster time to play or a mobile frame rate. Profile cold starts,
frame pacing and thermal behaviour on hardware before making an FPS claim.

## Repeated garage checks

Each launch opened a fresh browser context using the same local asset
interception, viewport, default Apex and live garage renderer. The first
eight launches alternated the baseline and streaming versions in two ABBA
blocks. The streaming version drew the chassis repeatedly before the other
assets were ready. Four subsequent launches in a separate Chromium process
tested the final version. It skips the empty podium, paints the selected
chassis once while loading and resumes normal motion when ready. A resize,
context restore or selection change invalidates that preview. No builds or
other test suites ran during these launches.

| Median of four launches per version | Baseline | Streaming | Final preview scheduling |
| --- | ---: | ---: | ---: |
| Navigation to renderer ready | 30.67 s | 31.57 s | 23.22 s |
| Waiting inside the renderer load promise | 12.86 s | 14.93 s | 9.14 s |

Navigation includes loading and evaluating the test bundle. The inner
measure includes the software renderer competing for CPU time while assets
are decoded. Every run with streaming requested 15 asset files. Variation
between launches, the separate process and the absence of mobile hardware
limit how far these results can be generalized.
