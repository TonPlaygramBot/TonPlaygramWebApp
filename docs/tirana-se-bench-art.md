# Southeast mapped public bench art

Scope: playable SE, x ∈ [700,3600] and z ∈ [400,3100] in the existing local projection. This is a model/profile staging slice for both Tirana games. It is not mounted by this draft.

Exact base: `875a24c205100a20d238c63000080f0f661692f7`. OSM source: archived game neighbourhood data (© OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright)), [core source acquisition receipts](../assets-source/tirana-neighbourhood/source-receipts.json). Physical dimensions, slats, colours and frame shapes are original representative art, not surveyed or copied. Only explicit OSM amenity, backrest and material tags select an appropriate shape. Unknown or contradicted tags fall back to the existing bench. No new pins, no relocations, no camera/input/physics changes, and no ETS2 assets or map/image derivatives.

## Selection and integration contract

- There are 165 existing mapped bench pins wholly in this zone; 113 have at least one relevant source tag. 100 have a complete enough combination for an authored variant; 75 are clear with the existing 1.1 m guards in **both** city variants and all **20 actual active Racing ribbons**. Tested subset: 55 wooden backed, 6 wooden backless, 14 neutral backless. A mapped metal-backed pin failed the clearance test and is not an eligible replacement. No changes to the disposition of rejected stock benches.
- Keep the existing curated `ParkFurniture` anchors, y, heading, visibility distance, selection priority, and original GLB fallback. Any local renderer opting in must call `southEastBenchVariant(osmPlace, isClear)` against its own street/building plus active track exclusion. Without a positive guard it will choose no variant. Replace an existing selected instance instead of adding a second bench.
- Merge original parts for each style into one vertex-colour mesh, share one rough material and cap 24 near variant instances / 4 batches (no new shadows). Preserve the far stock LOD when integration cannot afford lower-detail authored variants. Near up to 204 triangles per style instance; simplified ≤48. `SE_BENCH_BUDGET` is the integration contract, not a runtime claim.
- Test: `node --test test/southEastBenchArt.node.mjs` (3 tests passed on the exact base plus these staged files), includes clearance, projected footprints, unknown tags, unsupported thresholds and no extra data geometry. Browser/handset/runtime integration not verified here.

## Building footprint evidence, not placed here

Four fresh [OpenStreetMap API](https://api.openstreetmap.org/api/0.6/map.json?bbox=19.8270,41.3115,19.8450,41.3240) tiles were compared against 34,054 rendered footprint records in each of the two world variants. Scanned the declared SE bounds; retained ordinary complete way rings wholly within scope; screened relation-member duplicates and matched both loaded worlds. Three otherwise unseen candidates: two overlap game envelopes within a conservative 3.5 m, one below pilot area threshold. No defensible new volume or same-ring, newly sourced height correction survived. This does not show completeness of real buildings. Public names and speculative private locations are not being added.

| OSM bbox (lon1,lat1,lon2,lat2) | raw JSON SHA-256 |
|---|---|
| 19.8270,41.3115,19.8450,41.3240 | 41605d215b5b0c6f428b6b913cf77c3b9c66e65b0291facbb5405ddf2fb667fc |
| 19.8450,41.3115,19.8625,41.3240 | c809f2d2c83ffc6fb1caa79918f0c29f42f2174603cae3838e60a63212609422 |
| 19.8270,41.2995,19.8450,41.3115 | 6b218ca05184c355ab7fbe9eba37b0501b148415c13eb9de5be67f12bea7ca4e |
| 19.8450,41.2995,19.8625,41.3115 | 9fcde35ba3dfa116e603911bf33a7e1025879f5a95b2cadaf2ca30cba5e40ffb |
