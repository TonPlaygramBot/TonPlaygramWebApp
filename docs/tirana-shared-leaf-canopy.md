# Tirana street tree crowns

Tirana 27 and Racing already select the same primary tree renderer through
`MatureTreeLayer`. A trunk may use an imported 3D model, an inexpensive
procedural fallback, or a camera-facing image at distance. The new work
retains the original population, orientation, species profiles, reported
source uncertainty, racing exclusions and distance hysteresis.

## Appearance

`CrownFoliage.ts` defines 58 leaf clusters for each of two shapes. The
upright trees have a higher shoulder. Spreading trees follow the lower
forks of the existing garden and umbrella models. Each imported 3D tree
receives matching leaf sprays at its original transform. The existing
model still supplies the trunk, branches and shadow. Cypress cards stay
separate.

The distant shader combines the original licensed texture and a projection
of the same procedural clusters. A lightness gradient separates the lower
and upper sprays. The shader compensates for darkening where leaf pixels
mix with transparent background in a mip level. Two views per profile
share a 512 by 512 atlas. The 128 by 128 leaf texture is also shared by
the medium and nearby fallback meshes. Both textures are drawn locally
from deterministic ellipses and retired after their last owner. No new
third-party graphics, requests or changes to published glTF assets are
required. Individual leaf coverage is an artistic estimate.

The main registry contains 121 retained garden-profile trees within 15 m
of the non-pedestrian Rruga e Kavajës segments. Rruga Myslym Shyri has
11 upright and two umbrella trees by the same query. These counts precede
scene-specific filtering and exclude the supplementary tree populations.

## Bounded rendering cost

The distance cards keep their geometry and draw count with one additional
atlas lookup. The imported profiles share the existing limit of eight
models, three on battery. Each adds 348 triangles and the two crown
profiles together add up to two draws per layer. Medium fallback leaves
use six triangles per cluster instead of twenty.

An isolated 1152 × 704 Chromium WebGL check used the actual tree registry
and current models, a neutral ground plane, matched lighting and the same
two camera positions before and after. A later adjustment lightened the
fallback leaf tint without changing the geometry. These counts include the
ground plane and describe the isolated render, without mobile FPS estimates.

| Camera | Selected trunks | Distance cards | Draws before / after | Triangles before / after |
| --- | ---: | ---: | ---: | ---: |
| Myslym Shyri | 1,044 | 1,023 | 12 / 14 | 46,236 / 49,020 |
| Lana timber bridge | 431 | 421 | 10 / 12 | 84,558 / 87,342 |

`CrownFoliage.navigation.test.ts` checks fixed geometry budgets, bounds,
normal lengths, instance transforms, texture lifetime and the shader paths.
