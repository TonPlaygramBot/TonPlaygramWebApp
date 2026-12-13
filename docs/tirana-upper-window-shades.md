# Upper window shades in Tirana 27 and Racing

Upper windows between the existing balconies now carry two types of shade. Striped canvas drops from an aluminium headbox with arms and a stitched, scalloped lower edge. Three stable opening depths vary along a floor. Elsewhere, two metal brackets carry seven angled timber blades. The finish stays consistent up a vertical stack.

The [existing wall panels](tirana-upper-wall-finish.md) also have four surface treatments. The red panels get staggered brickwork, the blue bands have glazed tile joints, the ochre bands carry a diamond relief and the sage panels have larger courses. The relief and slight rain marks beneath the sills fade with viewing distance and pixel size. This uses the existing wall coordinates, storey grid, colours and textures.

## Scope and sources

The mapped outlines, tags and available street names come from the repository's [OpenStreetMap](https://www.openstreetmap.org/copyright) extract, © OpenStreetMap contributors under ODbL 1.0. The new details are original procedural art. The [existing apartment references](tirana-neighborhood-rooftops-sources.md) and [balcony kit](tirana-balcony-life.md) provide context for the striped cloth and local palette. Individual shades, wall finishes and mounting positions are artistic estimates.

The shared map has 1,816 distinct buildings eligible for one or both changes. Of these, 242 qualify for both. These counts precede streaming, active world overrides and camera culling.

| Feature | Eligible buildings | Candidate details | Occupied 960 m cells |
| --- | ---: | ---: | ---: |
| Upper wall material | 1,813 | 97,318 projected window bays | 41 |
| Projecting shades | 245 | 9,676 canvas shades and 6,238 timber shades | 27 |

The shade candidates include 21 street names in the source tags. Only marked upper-floor windows on eligible residential buildings can receive physical pieces. The [apartment trim](tirana-apartment-balcony-details.md) selector leaves shutters, flower boxes, AC units, balconies, narrow openings and separately authored walls clear. A low window guard can still have a shade over it. Civic buildings use their own kit. The new geometry leaves doors, paths, collision and storey counts unchanged.

## Rendering limits

The existing near pass supplies the exact matrices of admitted windows for both GLB and baked geometry. A weak map releases candidates with the host cache. Back-facing walls and distant windows are skipped. The two instanced batches share a material. The extension of the fabric is a static per-instance attribute. No extra texture, download, clock, shadow pass or light is needed.

| Quality | Range | Canvas | Timber | Maximum added triangles |
| --- | ---: | ---: | ---: | ---: |
| Normal | 66 m | 30 | 24 | 6,750 |
| Battery | 36 m | 9 | 7 | 2,005 |

These are geometry budgets. No frame time on a physical phone was measured.

## Verification

The isolated WebGL comparison uses the regular game shells, windows and facade layers on neutral ground. Both views use one set of cameras. The table gives nearby street viewpoints in the shared map, with suggested aim points on each building. Use a height of about 8–11 m above the street and move towards the wall for a closer view.

| Street | OSM ID | Camera X, Z | Wall X, Z |
| --- | --- | --- | --- |
| Rruga Nasi Pavllo | 550669242 | 618.46, 670.64 | 646.20, 660.19 |
| Rruga Loni Ligori | 332164379 | −3224.26, −859.53 | −3202.29, −839.62 |
| Rruga Ëngjëll Mashi | 671777368 | −3422.38, 174.70 | −3429.72, 193.47 |
| Kosovarëve | 533348421 | −768.14, 1269.74 | −746.80, 1282.08 |

Run from `webapp` for the layout, matrix, culling, lifecycle and coverage checks.

```sh
node_modules/.bin/vitest run --pool=forks --minWorkers=1 --maxWorkers=1 --no-isolate src/games/tirana-city-completion/{UpperShades,ApartmentTrim,HomeWindows,BalconyLife}.navigation.test.ts src/games/tirana-neighbourhood/upperWallFinish.test.ts
```

From the repository root, run `node --test --test-concurrency=1 test/tiranaCityCompletionRuntime.test.mjs test/tiranaApartmentFacadeLayers.test.mjs test/tiranaFacadeWallDistance.test.mjs` for the adjacent city contracts.
