# Tirana construction status and façades

The shared neighbourhood layer renders the same original footprints in Tirana
Streets, Tirana 27 and Racing. Its old construction filter skipped the entire
close-range finish even where the source now describes an ordinary building.

## Coverage

Of 193 neighbourhood footprints with construction tags, 192 way IDs still
appeared in the Albania extract. We required the same OSM ID and a closed way
with approximate overlap of at least 70% in each direction. The importer samples
the union of the two extents on a 48 × 48 grid. This is a conservative identity
check for rendering, not a cadastral comparison.

| Current OSM classification | Count | Rendering |
| --- | ---: | --- |
| Construction | 148 | Unfinished slab and concrete piers, safety mesh, partial brick infill, ribbed hoarding and gate |
| Apartments | 33 | Existing apartment wall and window treatment |
| Unspecified building | 4 | Existing general building finish |
| Ruins | 1 | Retain the source shell without active site detail |
| Major footprint change | 6 | Retain the original, pending review |
| Absent way ID | 1 | Retain the original, pending review |

These are map classifications as of the extract date. They do not establish
a completion or occupancy date. No new addresses, floor counts, surveyed
dimensions or collision footprints are inferred. Original heights remain,
including one-storey placeholders where levels were missing. The mesh details
are procedural visual approximations. They are not observations of the exact
gate, brick courses or scaffold at an address.

The resolver only acts on previously construction-tagged render copies.
Both the district shell and close render pass use it. Local detail is bounded
to the top of the existing shell and projects less than 13 cm from a wall.
The longest elevation gets full detail. Other sides use a cheaper rhythm of
panels and supports. Geometry is batched by cell with the existing trim material
and released by the existing cell eviction path. No new texture assets, runtime
network calls, or per-frame simulation steps are required.

A mesh audit of these 148 footprints counted 257,938 triangles across the
entire set, with at most 3,042 triangles for one site. Distant district
shells do not load this relief. These counts describe the geometry in
isolation and are not measurements of frame rate or concurrent draw calls.

## Reproduce

Source © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL, via [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html).
Snapshot timestamp `2026-12-12T21:21:21Z`, SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Use the pinned local PBF, Python 3.11+ with osmium, and Node. The public
latest download changes over time. Review exclusions on stderr and diff the
output before replacing the checked-in table.

```sh
python webapp/scripts/tirana/extract_construction_status.py /path/to/albania.osm.pbf > /tmp/constructionStatusData.mjs
diff -u webapp/src/games/tirana-neighbourhood/constructionStatusData.mjs /tmp/constructionStatusData.mjs
npm run test:navigation --prefix webapp -- siteFormwork --maxWorkers=1 --minWorkers=1
node --test --test-isolation=none test/tiranaWallWindows.test.mjs test/tiranaApartmentFacadeLayers.test.mjs test/tiranaCityCompletion.test.mjs test/tiranaCityCompletionRuntime.test.mjs
```

Suggested checks include way 835267497 on Rruga Shijaku, way 1207886679 on
Rruga Hamdi Pepo and way 1300722842 on Rruga e Kavajës for active works, and
way 1222375129 on Rruga Jordan Misja for the updated apartment treatment.

## Generic formwork colour refinement (local candidate)

The existing procedural concrete and matte metal hoarding receive a subtle vertical colour gradient representing ordinary contact dirt and weather exposure. It is an original material interpretation, not a site survey. The four existing fixture corners keep identical colour values across the two triangles of each face, so the gradient creates no artificial seam. The existing dimensions, triangles, UVs, mesh ownership, collision, material, draw batches and dark/yellow safety markings are unchanged; the colour refinement does not create or modify any physical access path. There are no new signs, assets, textures or per-frame operations.

Four fictional geometry fixtures in the navigation test pin the pre-change position and UV hashes for 730, 310, 738 and 2,254 triangles respectively. This test is distinct from a photorealistic WebGL comparison or physical mobile FPS measurement. A stationary crane asset in a fictional neutral scene would be a separate visual project and is not part of this candidate.
