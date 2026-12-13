# Snooker table

Author: MesXwi — https://sketchfab.com/MesXwi

Source recorded in the uploaded GLB: https://sketchfab.com/3d-models/snooker-table-b5930e8c780a4eabaad4e3e9be23ef09

Licence recorded in the uploaded GLB: CC BY-NC 4.0 — https://creativecommons.org/licenses/by-nc/4.0/

Supplied file: `snooker_table(1).glb` (255,951,228 bytes).
The source SHA-256 is embedded in the prepared GLB and `snookerUploadedTableGeometry.json`.

Modifications: retained the 22 table meshes; removed display balls, cues, cue boxes and the suspended lamp; repacked retained accessor values without changing them; retained all 21 textures at their original dimensions (18 at 4096 × 4096 and three at 1024 × 1024), preserving alpha maps as PNG and re-encoding opaque maps as JPEG (quality 88, no chroma subsampling). No upscaling or downsampling is applied. Maps are stored as relative texture files alongside the geometry GLB without further re-encoding. Original materials, UV layout, pocket irons, nets and eight legs are retained. At runtime, the bed is uniformly fitted to the existing game footprint and only the lower leg sections are extended to reach the existing arena floor.

The source's noncommercial licence is retained. This change does not establish additional commercial-use permission.

The snooker-v1.bin procedural startup profile is derived from that same MesXwi table and distributed under the same CC BY-NC 4.0 terms. It encodes the authored vertex profiles and index walks without quantization, folds each part's parent transforms into a placement matrix, and includes smaller WebP mip levels for first paint. The original full-resolution maps above replace the starting mips progressively. Rebuild the profile with node webapp/scripts/build-snooker-profile.mjs.
