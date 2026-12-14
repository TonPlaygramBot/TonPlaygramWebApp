# Tirana street margins and unpaved paths

The Tirana 27 and Racing world archives share this visual pass. The previous
named-street colour sometimes overrode the sidewalk material already recorded
in the archive. A second issue left the diffuse joints, normal and roughness
of a tiled slab under dirt and gravel.

## Street margins

The offline review matched 678 archived segments across 126 OpenStreetMap
ways, including 21 named streets. It found 1,134 side assignments before
building, road, channel and neighbouring pavement clipping.

| Side evidence | Assignments | Rendered treatment |
| --- | ---: | --- |
| Paving stones | 166 | Offset pavers, including Mine Peza, Bardhyl and Bajram Curri |
| Concrete | 28 | Larger concrete panels on Myslym Shyri |
| Sett | 2 | Small stone courses on Myslym Shyri |
| No attached walk alongside asphalt | 239 | Untiled margins, including sections of Kavajës and Bulevardi i Ri |
| No attached walk alongside loose surfaces | 699 | Untiled margins, including approaches to the west and north |

Only matching endpoints, original node identities, way, class, grade and
unambiguous source geometry qualify. Reversed source ways swap side evidence
before comparison. The new check leaves existing reviewed deltas and the
Ali Demi and Kalaja treatments alone. A later coordinate, palette or side tag
change invalidates that override. A separate mapped footway retains its own
finish. Existing clipping can hide part or all of an assigned strip.

## Footpaths

2,661 walk segments use the shared loose ground material. These include
1,236 dirt or ground segments, 458 gravel, 210 fine gravel and 757 compacted
or unspecified unpaved segments. Both terrain and flat batches encode the
aggregate in the unused second material byte for this surface. World-space
facets fade with pixel footprint. This replaces the old tile grid without
new textures, geometry, draw calls or per-frame JavaScript. Tints, grain
and stone sizes are artistic. The source does not establish exact visual
colours, current repair state or whether an untiled verge has vegetation.
Traffic, routing, curb heights and collision footprints are unchanged.

## Reproduction

Source © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html)
snapshot 2026-12-12T21:21:21Z, PBF SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Use Python with osmium and compare regenerated output before replacing it.

```sh
python3 webapp/scripts/tirana/extract_street_segments.py albania.osm.pbf /tmp/streets.gz
node webapp/scripts/tirana/checkStreetMargins.mjs /tmp/streets.gz >/tmp/marginEvidence.mjs
cmp /tmp/marginEvidence.mjs webapp/src/games/tirana-environment/marginEvidence.mjs
node --test test/tiranaStreetGround.test.mjs
npm run test:navigation --prefix webapp -- StreetGround --maxWorkers=1 --minWorkers=1
```
