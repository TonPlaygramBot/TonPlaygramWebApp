# Parallel street review queue
Run on the exact TonPlayGram source before creating render changes:
```sh
node scripts/tirana-route-batches.mjs --summary --batches=24
node scripts/tirana-route-batches.mjs --batches=24 > /tmp/tirana-review-packets.json
node --test test/tiranaRouteBatches.test.mjs test/tiranaStreetCoverage.test.mjs
```
The offline pass only assigns work. It uses the two actual game-world road inputs,
canonicalizes direction, groups street labels (including aliases on identical
geometry), and retains source IDs and both-world or one-world membership. Unnamed
roads stay in the workload, grouped by map cell. Multiple disconnected segments
may share a name, so do not infer a contiguous route from the name.

Reviewers manually open Google Street View, check both sides and note the capture
month and evidence. Use independent OSM, permitted authoritative mapping, or
original licensed references for exact spatial edits. No automated Google
panorama retrieval, image copying or tracing. Do not infer absent architecture or
businesses from an obscured view. Reviewers work in separate branches by corridor.
After implementing an approved edit, inspect both game renderers and record
side-by-side runtime evidence. The generated queue intentionally never sets a
verified label or changes a game asset.
