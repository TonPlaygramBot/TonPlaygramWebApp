# Lana crossing surfaces in Tirana 27 and Racing

The shared landscape renderer now matches **20 existing pedestrian and cycle
bridge segments, 571.5 m of centreline**. Parallel ways count separately.
These are routes across the channel, not a count of distinct structures.

The source is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. The local Geofabrik Albania PBF has replication time
`2026-12-12T21:21:21Z` and SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
`lanaBridgeDecks.mjs` records each way ID, version, projected endpoints,
surface and positive lighting tag. To check a row, project each OSM node
using the city's origin (41.3275° N, 19.8188° E), 111320 metres per degree
and the origin latitude's cosine for longitude. Round to centimetres.
Only an existing above-ground pedestrian or cycle bridge with both endpoint
pairs identical, in either direction, receives that profile. This avoids
borrowing a finish from a nearby carriageway. Other walk decks keep their
own archived material where supported.

| Walk and cycle finishes | Ways | Examples |
| --- | ---: | --- |
| Paving stones | 8 | ETC shared crossing 176211265, Brryli 1225086421 and 1225086425 |
| Asphalt | 7 | Sami Frashëri 666339402 and 727041333, boulevard cycleway 733085213 |
| Concrete | 3 | Norbert Jokl sidewalks 1225086410 and 1225086411 |
| Wood | 1 | Shared footpath 459034652 |
| General paved | 1 | Path 176211261 retains the default paving texture |

The ETC path follows the [existing red ribs](tirana-etc-corridor.md). Both
that path and the timber crossing have unsegregated shared access, so the
metal landing strips stop within the deck and no dividing line is drawn.
The historic Ura e Tabakëve and the Ibrahim Rugova polygon are outside this
profile table. Their geometry, city roads, collision and walking heights
are unchanged.

The bridge shader repeats the existing local CC0 [material sets](tirana-lana-environment.md)
in metres across each box face. The master landscape owns the textures
for both the channel and bridge materials. One unit cube still serves the
deck, rail and support instances. Adjacent rail bays share a grounded post.
Rail insets use the city night factor only on the 15 positively tagged
`lit=yes` paths. The remaining five have no positive lighting evidence.
The inserts share at most one extra nearby batch per cell, stop at the
existing race and road exclusions and have no point lights. The railing
finishes, lens positions, colour, joint and bearing details are original
visual interpretations. The source does not establish current fixtures,
exact materials of handrails or their dimensions.

For in-game review, camera and target coordinates are metres in the game
frame before terrain displacement.

| View | Camera | Target |
| --- | --- | --- |
| Timber deck | (-648.85, 1.65, 547.65) | (-646.8, 1.0, 558.5) |
| ETC approach | (279.17, 1.68, 352.91) | (281.5, 1.45, 363.4) |

`LanaBridgeDecks.test.ts` checks all 20 against live world geometry,
surface selection, length, width and height, texture ownership, support
continuity, race exclusion, night response, detail range and disposal.

### Timber bridge landing clearance

The green surfaces over the landings came from the park strips on ways
248993243 and 248993239. Their original corner triangles spanned roughly
650 m. Applying terrain heights only at those corners put the grass up to
0.78 m above local ground, across the 0.17 m deck. The shared neighbourhood
renderer now subdivides these two clipped strips at the same 15 m spacing
as the city terrain lattice. The park boundaries and the bridge stay in
place. The two strips remain part of the existing merged park draw.

`LanaBankCover.test.ts` reproduces the vertex lift in Three.js and samples
the lifted top face and both banks at the centreline and 1.44 m to either
side. The minimum clearance in 82 bank intersections was 0.1197 m.
