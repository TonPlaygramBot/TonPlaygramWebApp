# Single-storey windows in Tirana 27 and Racing

The [low-rise finish](tirana-low-rise-facades.md) now varies the tint of the existing plaster and adds alternating masonry blocks along the piers, washed streaks beneath projecting trim and softer shadows above each window. It follows the original wall coordinates and the existing fade, including on slopes. The shader keeps the same texture samplers and vertex data.

Nearby, the [roofline layout](tirana-low-rise-rooflines.md) also fits projecting limestone surrounds to existing panes. One variant has a bowed iron grille with enamelled bars and brass drops. The other has a tapered terracotta box, folded leaves and coloured geraniums. Blinds, shutters, fabric shades, downpipes, entrances and roof profiles retain their existing placement. The attached details have no collision or gameplay surface.

## Coverage

The shared source map gives the following counts before height overrides, racing course exclusions, streaming and camera culling. Each building is counted once. The local sample uses the mean of the footprint vertices within 800 m of the game coordinate (959.78, 181.98) near Minibashkia 2. It is a circular sample and does not represent an administrative boundary.

| Feature | Citywide | Local sample |
| --- | ---: | ---: |
| Single-tier shells with projected openings | 26,158 | 728 |
| Existing window positions on these shells | 281,292 | 7,820 |
| Shells eligible for 3D surrounds | 19,357 | 281 |
| Iron grilles | 117,131 | 1,804 |
| Flower boxes | 70,104 | 1,043 |

The fitted shells span 77 map cells of 960 m and 164 distinct street names in source tags. The eligibility rules retain named sites, surveyed finishes, previously modelled roofs, yards, commercial fronts and regional kits. Buildings in the new civic and education registry now defer to their own exterior treatment, including generic outlines missing the original amenity tag.

The footprints come from the repository's map data, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. All new trim, flowers, ironwork and surface patterns are original procedural artwork. The generic outlines include buildings without a recorded use or height. Colours, hardware and window spacing are visual interpretations. There is no claim of a survey of individual houses.

## Runtime budget

Two instanced meshes share a material. No new image, download, light or shadow pass is needed. The existing 0.3 second facade refresh selects the closest openings facing the viewer, independently for each design. The same buffered edge test as the rainwater pipes and awnings excludes the race ribbon.

| Profile | Range | Iron | Flower boxes | Maximum added triangles |
| --- | ---: | ---: | ---: | ---: |
| Normal | 46 m | 24 | 13 | 9,608 |
| Battery | 24 m | 8 | 4 | 3,088 |

These are geometric limits. Mobile frame time was not measured.

## Verification

The comparison renders isolated map buildings 398662864, 460067698, 928993254 and 1210628986 in daylight with the shared shell, glass and near facade layers on neutral ground. The last two are in the local sample. A full city view also includes streets, vegetation, traffic and neighbouring walls.

Run the focused unit tests from `webapp`.

```sh
node_modules/.bin/vitest run --pool=forks --minWorkers=1 --maxWorkers=1 --no-isolate src/games/tirana-city-completion/{Roofline,WindowSills,GroundBays}.test.ts src/games/tirana-neighbourhood/{lowRiseFacade,upperWallFinish}.test.ts
```

From the repository root, `node --test test/tiranaCityCompletionRuntime.test.mjs` checks the combined layer's capacities and disposal.
