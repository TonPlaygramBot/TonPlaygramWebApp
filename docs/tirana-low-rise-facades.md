# Single-storey wall finishes in Tirana 27 and Racing

The shared neighbourhood renderer already projects windows onto distant
walls and replaces their glass with individual panes close to the camera.
The upper-floor treatment skipped the large group of buildings drawn with
a single tier. Their near windows stayed flat blue and uniform.

The new finish follows those existing openings. Four seeded treatments
vary the panel edges, lintels, sill shadows, stone base, coping and
weathered trim under the roof. Two variants include side shutters. The
original pane shader supplies the glass recess, blinds, fabric folds and
daylight reflection. Existing indoor lighting still controls night views.

These details are an original interpretation of common low-rise exteriors.
The source map gives the footprints. It does not establish current shop
use, individual shutter colours or measured window positions. Most of
the affected shells use the project's existing fallback height. No new
storeys or doors are inferred. Existing named sites, source materials and
colours, special structures, commercial frontage owners, authored models
and Kodra e Priftit plaster retain their existing treatment.

## Scope

The coverage test checks for at least one real projected bay on each
eligible outline. It counts 26,370 mapped buildings, 118,192 exterior
wall segments and 285,869 existing bays across 78 map cells of 960 m
per side. Of these buildings, 24,484
carry a generic building tag, 1,338 an apartment tag and 548 a residential
tag. The counts are scene eligibility before streaming and occlusion.
The map is credited to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under ODbL 1.0.

The rendering change reuses the licensed wall and surface-response
atlases. No new images, network requests, vertex attributes, triangles,
lights or draw calls are required. One spare bit in the wall finish
marks the single-tier treatment. Glass uses the same lower-byte seed
in both passes. The facade shader interpolates the vertical fraction of
each wall in its existing facade varying. This keeps the stone courses
level on raised building bases. Smoothing follows projected pixel size
and the existing distance fade. Close-up shading adds fragment work.
Mobile frame times have not been measured.

For generic projection calls, the neighbourhood marker selects the city
profile. Old district layouts keep their district defaults. Physical
upper-floor layouts respect their mesh column limits. When painting the
full wall, the renderer explicitly keeps the narrow fallback opening even
where a full glass unit would exceed that limit.

## Checks

The WebGL fixture compares the same four source outlines with the finish
disabled on the left and enabled on the right. In order they are
`338973982`, `318664715`, `318665809` and `332167593`. Rows one and
three use the streamed shell. Rows two and four include the close pane
geometry. This isolates the facade work from roofs, yards and other city
layers.

From the webapp directory run the focused material and geometry tests.

```sh
node_modules/.bin/vitest run --pool=forks --maxWorkers=1 --minWorkers=1 --no-isolate src/games/tirana-neighbourhood/lowRiseFacade.test.ts src/games/tirana-neighbourhood/upperFacade.test.ts src/games/tirana-neighbourhood/facadePhotomaterials.test.ts
```
