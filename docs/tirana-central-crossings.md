# Central and west Tirana pedestrian crossings

This page describes the first 205 candidate nodes. The [citywide audit](tirana-citywide-crossings.md) covers the expanded archive, control markings and shared rendering checks.

Tirana 27 and Racing use the same street geometry. The central archive kept the street names and positions but discarded many crossing tags. A second source check restored **87 crossing locations on 31 named streets**, with 562 white stripes in the existing instanced paint batch. Individual race circuits can hide whole crossings.

| Selected corridor | Added crossings |
| --- | ---: |
| Rruga e Kavajës | 13 |
| Rruga Muhamet Gjollesha, including 21 Dhjetori | 11 |
| Rruga Vaso Pasha | 8 |
| Rruga Myslym Shyri | 7 |
| Rruga Sami Frashëri | 6 |
| Rruga e Durrësit | 5 |
| Rruga Mine Peza | 3 |
| Rruga Ismail Qemali | 2 |

## Provenance and exclusions

The local Albania PBF, SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`, was checked for named, public, ground-level asphalt streets in the central-west area and Blloku. Coordinates follow the existing Tirana origin and cosine longitude correction. The offline script retains 205 crossing nodes with an explicit `zebra` value in `crossing_ref`, `crossing` or `crossing:markings`. Negative markings, islands and ambiguous names are excluded. Traffic lights or an uncontrolled crossing alone give no authority to add stripes. Example records include [Myslym Shyri](https://www.openstreetmap.org/node/6178380330), [Ismail Qemali](https://www.openstreetmap.org/node/4546181445) and [Mine Peza](https://www.openstreetmap.org/node/4551484142).

The shared compiler requires exactly two matching arms at the precise source coordinate. Their endpoint IDs must match where retained. Each pair must have equal width, enough continuous asphalt to seat the paint, and a bend small enough for the existing 6 cm caps. Existing signal beds, drawn crossings, building footprints, side streets, neighbouring carriageways and circuit barriers take priority. Road widths, street geometry, physics and traffic routing stay unchanged.

The accepted nodes supply the centre of each crossing. Stripe width, spacing and travel direction across the street are inferred from its rendered arms. The shoulder lines stop before the painted bars. Short cycle paint sections crossing the reserved space are trimmed along their own axes. A bicycle stencil intersecting a crossing is omitted as a whole. Area checks on the previous paint found 384 shoulder pieces, 150 centre paint pieces and 61 cycling paint pieces entering the new crossing envelopes. The central boulevard check also found nine old stripe/shoulder intersections, handled by the same clipping operation.

Where a raised sidewalk exists, its two lips use the same rectangle as the crossing. The renderer keeps the explicitly raised kerb at [node 4655259316](https://www.openstreetmap.org/node/4655259316). Twelve other accepted nodes specify a lowered kerb. The remaining 74 follow the existing visual convention of a lowered lip. The work does not assert present-day pavement condition or accessibility. No new photographs were available to this offline pass.

Geography © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

## Reproduction

With the local Albania extract and Python osmium installed, run from the repository root.

```sh
python3 webapp/scripts/extract-tirana-node-zebras.py /path/to/albania.osm.pbf
node --test --test-isolation=none test/tiranaNodeZebras.test.mjs test/tiranaMappedBoulevardZebras.test.mjs test/tiranaTaggedCrossings.test.mjs test/tiranaCentralCycleways.test.mjs test/tiranaStreetDetail.test.mjs
npm run test:navigation --prefix webapp -- NodeZebras.navigation CentralCycleways.navigation --maxWorkers=1 --minWorkers=1
```

Street-level checks at Vaso Pasha and Myslym Shyri exposed a second centreline painted independently of the street-detail decals. Both city painters test the full dash against the shared crossing grid, including the extension added by each strip geometry. An overlapping dash is omitted. Elevated bridges retain their own paint.
