# Existing transit shelter timber surface

Both existing NorthernTransitLayer and legacy StreetLifeLayer use TransitFinish for one instanced box draw, with explicit independent tags. The authored shelter seat slats used periodic sine-wave wood grain; this replaces only the grain with a scanned timber texture and a close-only roughness/dielectric response. Existing colors, positions, dimensions, support geometry, bolt/bevel details, deck/bed/foot/bin/plain material branches, glazing, signs, transit behavior and lamp emissive controls remain unchanged. No mapped sites or new seating geometry.

## CC0 material provenance

Poly Haven [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood), Rob Tuytel, [CC0](https://polyhaven.com/license/). Official [files API](https://api.polyhaven.com/files/fine_grained_wood), full 0.6m-wide source. Freely downloaded (no paid service).

- [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fine_grained_wood/fine_grained_wood_col_1k.jpg), 336,305 bytes, MD5 3db9decdde678e087e67ff99d30c0a73; SHA256 d171f45ef01bc6e239b00dfaa4961bcd27f7d8e93e3962da3bd3d0ce703d802c.
- [1K roughness](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fine_grained_wood/fine_grained_wood_rough_1k.jpg), 215,155 bytes, MD5 5e29204cca6747b5df219e9a7255540f; SHA256 f281f682e62fe322303dfeaa13dac18b5cb9e113617fe0aca43605b49161d82b.

Both full 1K maps resized to 128×64 using Lanczos (wood grain is vertical, so the higher transverse resolution preserves fibers). Convert diffuse to linear-light sRGB and calculate Rec.709 luminance; roughness grayscale as scalar. Normalize each around the median using the larger 5th/95th percentile span and clamp signed signal [-1,1]. Pack round((.5+.5*signal)*255) into RGBA red/green channels; B=0, A=255. Luminance q5/median/q95 .0256455/.0337644/.0436180, roughness .870588/.890196/.909804. Exact 32,768-byte packed RGBA SHA256 88b72474d1978a3f56c09a5a291f6e43ef88d9a0720f4951d1bbc8dbda7dd6a1.

One locally embedded mipmapped texture per existing TransitFinish cloned material, no new network fetch. Sample physical slat coordinates at .6m repeat length with grain-aligned V mapping and deterministic per-instance phase. Only the existing slat tag samples it, and only while original footprint detail >0. Keep original tint, bevel and bolts; use relative luminance up to ±27.5%, roughness ±.12 and fade toward nonmetallic wood for close samples; when original detail fades to zero the original distant material is preserved. Owner disposal emits one scene-owned texture release and removes the listener.

## Checks

- 2/2 source-extracted Node tests exact scan bytes, original mesh transforms/geometry and tag semantics, shader scope, brightness/emission, one-time disposal both variants.
- 48/48 actual WebGL executions (24 matched old/new pairs) with the real TransitFinish shader, anonymous art fixture exact existing seat slat dimensions and all non-slat tags. Portrait 390×844/landscape 844×390, day/night, both existing legacy/Northern variants, close/far/no-slat. All 16 unaffected pairs (fully faded far footprint at approximately 106m and no-slat) pixel-identical. All eight close pairs show differences. Transitional LOD is blended, not claimed identical.
- Northern fragment 2 draws, 266 triangles; legacy 2 draws, 278 triangles. Both two geometries, exact matrices/instance colors/tags. No-slat 194 triangles in both versions. 0→1 texture per active material, 32KB base/~42.7KB mip chain, one scalar varying, no new geometry or draw. Texture retired exactly once through double-dispose check for all 24 candidate runs.
- Test fixture is not the full mapped city; physical S25 FPS/load remains unverified.
