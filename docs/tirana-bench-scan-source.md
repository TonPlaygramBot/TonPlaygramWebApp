# Generic public bench CC0 surface source receipt

This is an offline material-only derivative, not imported geometry or a change to mapped furniture positions, collisions, widths, seat anchors, styles, counts, lighting or path clearances. The previously existing timber and metal bench geometry stays unchanged; stone and battery/offline fallback remain procedural.

## Source and rights
Both source materials by Rob Tuytel, from Poly Haven, official CC0: https://polyhaven.com/license/ (checked 2026-12-25).
- [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood), 0.6m source width, public 1K diffuse and roughness JPEGs.
- [Metal Plate 02](https://polyhaven.com/a/metal_plate_02), 2m source width, public 1K diffuse and roughness JPEGs.
- Exact source file metadata retrieved once from official https://api.polyhaven.com/files/fine_grained_wood and https://api.polyhaven.com/files/metal_plate_02; no live API access, attribution is recorded voluntarily. Source payload byte counts and MD5 verified against metadata; SHA-256 below.

| Material / map | Source download | bytes | provider MD5 | SHA256 |
| --- | --- | ---: | --- | --- |
| fine_grained_wood Diffuse | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fine_grained_wood/fine_grained_wood_col_1k.jpg | 336305 | `3db9decdde678e087e67ff99d30c0a73` | `d171f45ef01bc6e239b00dfaa4961bcd27f7d8e93e3962da3bd3d0ce703d802c` |
| fine_grained_wood Rough | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fine_grained_wood/fine_grained_wood_rough_1k.jpg | 215155 | `5e29204cca6747b5df219e9a7255540f` | `f281f682e62fe322303dfeaa13dac18b5cb9e113617fe0aca43605b49161d82b` |
| metal_plate_02 Diffuse | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_diff_1k.jpg | 625917 | `531b7e067dc537e0b3c7962175e04ffd` | `6e80877d0e9d5973d96298c6091df7ace906b0a6760afc4f3592e4855f3f1d4c` |
| metal_plate_02 Rough | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_rough_1k.jpg | 911772 | `1fa97d5031aa575656a316bfd404ca4d` | `73a6bd6393f6de7be42058584c2d382f2a3e9148ceabc2d02e748e2c860e74d1` |

## Derivative
Runtime: `webapp/public/assets/tirana-streets/city-realism/bench-cc0-scans-512.png`, 512×512 RGBA PNG, 802,083 bytes, SHA256 `8ce20f1944fa200dfc54c83279d825fcdd5348ad28ae8fde5788f1f9d584e0fc`.
Resampled 1K maps to 512×512 with Lanczos; relative linear-light luminance is normalized separately by measured 2nd/98th percentiles and stored in R (wood) and B (metal). G and A retain respective source roughness greyscale. No watermarks or protected content. Texture has no color-space transform and uses one local sampler, no normal/displacement maps. Existing bench vertex identity supplies original hues; shader uses rotated grain in bench-local frame and intentionally rescales metal micro-detail for narrower supports, with distance/fwidth fading.
- fine_grained_wood: linear luminance percentile bounds 0.019209792314399843, 0.053998152275089126.
- metal_plate_02: linear luminance percentile bounds 0.045416035452054776, 0.11030190066791598.

The scan loads only once per ParkFurniture after an existing timber/metal seat comes within 16m in non-battery mode. Battery mode and stone use original material; offline/error and late disposal covered by regression tests. Decoded base texture 1 MiB, mip chain approximately 1.33 MiB, no added geometry or draw.
