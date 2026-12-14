# Shared façades and roof edges in Tirana

## Evidence and limits

The source was [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html)
at 2026-12-12T21:21:21Z, SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. No photographic textures or third-party building assets were added.

A check of 31,516 ordinary numeric neighbourhood ways before the footprint
revision found no extra storey counts or roof heights among unchanged outlines.
No additional storeys were inferred. A roof shape without a rise or pitch still
does not establish the ridge height. Existing estimated heights, source points,
roof silhouettes, collision and access remain unchanged in this renderer.

## Shared walls

Two separate buildings could receive glass and concrete coping on both sides
of a common wall. The offline review requires exact ordered outlines at the
game's centimetre precision and a complete edge with the same OSM node IDs.
The two polygons must have opposite interiors at that edge. Only pairs of
ordinary closed ways with an edge at least one metre long participate.
Reviewed footprint replacements, parts, holes, raised volumes, separately
authored housing, sloping roofs and dedicated buildings are excluded.

The game verifies both endpoints and winding against the buildings present in
the current world. It checks the adjacent roof in the local terrain frame
when a wall streams in. An adjacent shell starting more than 10 cm above
this base is skipped. A projected pane must clear the neighbouring roof by
2 cm. This margin avoids drawing through the existing 1.8 cm roof overlay.
On a partially exposed wall, the lower blank strip ends between storeys.
The upper strip keeps the original floor, pane and shutter indices. Copings
stay on the taller roof only. Equal tops have no separating concrete ridge.

| Measurement on the shared map | Count |
| --- | ---: |
| Confirmed wall segments | 1,793 |
| Participating outlines | 2,148 |
| Occupied 960 m grid cells | 59 |
| Close glass quads omitted | 15,419 |
| Distant painted openings omitted | 15,704 |
| Projected faces retaining exposed upper floors | 244 |
| Overlapping or buried coping strips omitted | 3,273 |

The two opening counts measure different levels of detail of the same
buildings. The distant pass also paints some narrow faces without modelling
individual panes. For example, [533764314](https://www.openstreetmap.org/way/533764314)
and [533764315](https://www.openstreetmap.org/way/533764315) on Rruga Skënder
Luarasi have ten and twelve mapped levels. On the shared side only the upper
two rows of the taller block are visible. These are model openings. Individual
sills and panes have not been surveyed.

## Explicit finishes

Previously the common plaster texture, grain and roughness could obscure even
recorded wall and roof colours. The existing material byte now keeps those
surfaces out of the generic atlas. No new textures, attributes or draw calls
are required. The render settings for reflectance and roughness are artistic
approximations. The audit counted 29 roof colours and 20 wall treatments,
including six stone, five metal, two sheeting, one glass and six other
explicit wall colours. The glass wall on [Rruga Kuvajt](https://www.openstreetmap.org/way/1180789897)
has a continuous opaque reflective finish instead of apartment panes. Nine
records with zero above-ground levels and three all-roof steel parts no longer
receive ordinary window rows or concrete crowns. This preserves their existing
collision shells pending better geometry evidence.

## Verification

Run from the repository root with Python 3.11+, pyosmium and the matching extract.

```sh
python3 webapp/scripts/tirana/extract_party_walls.py /path/to/albania.osm.pbf > /tmp/tirana-walls.mjs
diff -u webapp/src/games/tirana-neighbourhood/matchedWalls.mjs /tmp/tirana-walls.mjs
npm run test:navigation --prefix webapp -- partyWalls.navigation exteriorRevisions.navigation --maxWorkers=1 --minWorkers=1
node --test --test-isolation=none test/tiranaDistrictStartup.test.cjs test/tiranaMobileWorldUpgrade.test.cjs test/tiranaFullBodyPresentation.test.mjs
```
