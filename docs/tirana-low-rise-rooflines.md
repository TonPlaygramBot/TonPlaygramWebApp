# Low-rise rooflines in Tirana 27 and Racing

Many short buildings in the shared city have a level concrete roof edge. The [low-rise facade pass](tirana-low-rise-facades.md) added plaster trim and window shading. The [yard layer](tirana-residential-shades.md) fitted several thousand courtyard fronts with three-dimensional details. The short shells outside those areas still had the same grey border along the skyline.

## Visible changes

The existing near facade layer now fits two designs over that border. One is a projecting clay coping with variations between adjacent tiles. The other is a stepped stone cornice with bevels and recessed joints. The course width is in game metres, so the tiles stay the same size on short and long walls. The joint pattern fades as the projected tiles approach one pixel in width.

A folded zinc gutter runs below either profile. Selected edges carry a bent rainwater pipe with collars, straps and a short discharge elbow. Some windows have striped or pale canvas sunshades. Their arms, folds and scalloped lower edge follow the width and centre of the existing pane. Projection and drop vary between windows on the same house.

The source geometry comes from the repository's [OpenStreetMap](https://www.openstreetmap.org/copyright) snapshot, © OpenStreetMap contributors, ODbL 1.0. The project's [neighbourhood reference notes](tirana-neighborhood-rooftops-sources.md) describe striped cloth on apartment facades. The [residential artwork](tirana-residential-shades.md) provides a local reference for clay colours and window trim. All new geometry and surface patterns are original procedural artwork. Individual finishes, pipe locations and shade colours are estimates. Many generic buildings still have the game's 3.2 m fallback height. No business or new building use is inferred here.

## Shared-map coverage

The coverage test counts a building once when at least one of its existing edges can receive trim. These counts exclude the new civic registry and use the common map before race-course exclusions, view distance, streaming and occlusion. The [projecting window trims](tirana-low-rise-sills.md) use the same edges when there is room clear of the entrance.

| Feature | Count |
| --- | ---: |
| Mapped building shells | 19,377 |
| Occupied 960 m map cells | 77 |
| Distinct street names in address tags | 164 |
| Edges with clay coping | 43,028 |
| Edges with stepped cornice | 43,295 |
| Rainwater pipes | 50,457 |
| Sunshade positions | 92,442 |

The existing low-rise and street-level filters keep named, commercial, separately finished and protected buildings and the regional and yard kits clear. Recorded roof tags and separately owned wall edges also take precedence. New details use the exterior ring. Projecting hardware stays clear of the existing entrance. A padded check along each edge tests the race ribbon on standard and custom courses. The original 32 cm high roof border still sets the top elevation. No change is made to storeys, footprints, doors, roads, player movement or collision.

## Rendering limits

Four instanced meshes share one material. The shader uses the mesh UVs for the joint pattern. The layer needs no new textures, network requests or lights. Local transforms are cached with the existing facade modules. Selection follows the existing 0.3 second refresh, closest first. Pipes and shades can appear only when their roof edge has a slot.

| Profile | Range by wall midpoint | Edges per design | Pipes | Shades | Maximum added triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Normal | 69 m | 36 | 22 | 24 | 12,038 |
| Battery | 34 m | 12 | 7 | 8 | 3,943 |

These are geometry budgets. No mobile frame rate is inferred.

## Checks

From `webapp`, run the facade tests with a single worker.

```sh
node_modules/.bin/vitest run --pool=forks --minWorkers=1 --maxWorkers=1 --no-isolate src/games/tirana-city-completion/{Roofline,GroundBays}.test.ts src/games/tirana-neighbourhood/{lowRiseFacade,upperWallFinish}.test.ts
```

From the repository root, `node --test test/tiranaCityCompletionRuntime.test.mjs` exercises both quality profiles, retirement and disposal.

The local WebGL comparison renders four isolated map buildings with the regular shell, close glass and facade kit, neutral ground and daylight. To inspect those same facades in the city, place the eye about 1.65 m above local ground and aim 2 m above the wall base. Street furniture, trees and traffic can obscure the view.

| Street | Way | Eye X, Z | Target X, Z |
| --- | --- | --- | --- |
| Rruga Ramazan Kasa | 398662864 | −521.91, −830.72 | −536.00, −827.96 |
| Rruga Kodra e Diellit | 460067698 | −1329.15, 1909.95 | −1316.55, 1909.91 |
| Rruga Besim Baxhaku | 486131424 | 2058.05, 2914.50 | 2072.39, 2915.10 |
| Ferit Xhajko | 398664638 | −501.08, −836.99 | −504.11, −851.02 |
