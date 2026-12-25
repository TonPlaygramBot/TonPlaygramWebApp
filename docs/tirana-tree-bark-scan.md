# Tirana shared bark microdetail — verified offline CC0 source
This is a generic bark *material detail*, not a replacement tree model, mapping survey, botanical identification or change to tree placement. Existing near/medium/distant tree shapes, canopy maps, source GLBs, square tree-bed geometry, positions, sizing, lighting, collisions, leaf alpha and draw budgets are unchanged. The current shared generic bark also supplies subtle previously existing grain modulation on the source plane GLB; source plane albedo and normal maps remain intact.

## Rights and exact source
[Bark Platanus](https://polyhaven.com/a/bark_platanus), by Dimitrios Savva / Poly Haven, 1.5 m wide, freely released [CC0](https://polyhaven.com/license/). Official file listing https://api.polyhaven.com/files/bark_platanus checked 2026-12-25; direct public 1K JPG downloads verified against provider byte counts/MD5. No runtime API/download or new account.

| Map | Official source | bytes | provider MD5 | SHA-256 |
| --- | --- | ---: | --- | --- |
| Diffuse | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_platanus/bark_platanus_diff_1k.jpg | 906704 | 2824272c2b693b7784bc2515d0728a8a | 4e302eeb6a66d50880484a08bd2c6e43974eb1636397d94d9c8bc54d508c2c1b |
| OpenGL normal | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_platanus/bark_platanus_nor_gl_1k.jpg | 1290168 | 850c131308d165e0ed3daa617a9a057f | af36a887dc9cac3ea70902bc6e26b1d3f2608f39f96880f6e7766d93fefe43f5 |

## Derivative
Crop source pixels (256,0,768,1024) from both maps, preserve aspect 1:2, Lanczos resize to 64×128. Convert diffuse to linear luminance (sRGB transfer + Rec709); relative signed luma normalized around measured median 0.06772632251521124 with scale 0.04478998788604012 (5th percentile 0.038256563469744306, 95th percentile 0.11251631040125136). Feather all crop boundaries into original procedural grain via cubic smoothstep across 5 horizontal and 7 vertical pixels. Tangent OpenGL normal X/Y encoded separately with same feather. Flip rows for DataTexture V orientation, encode signed channels to 8-bit using zero=128. The offline packed 64×128×3 byte stream length 24,576, SHA-256 a73a7042733f2d3bdcad74bdf8a33670f86f129be9f01c6bda21c8d9aa60aa61, embedded in treeBarkScan.mjs. Original 64×128 RGBA bark and normal allocations unchanged (each 32,768 bytes); no new runtime texture, sampler, draw, or external fetch. Shared base hue and original analytic bark plates retained; source relative luma adds bounded grain; near detail blends actual tangent XY into existing generated normal, reconstructs positive Z and normalizes. Existing UV scale preserved, not a calibrated texture scale or species identification for every tree.

## Verification
3 Node regression tests of source digest/feather, actual production-extracted texture generators and normal length/positive hemisphere, original upright/column mesh counts. 12 matched actual WebGL neutral tree fragment screenshots in portrait/landscape, source-derived exact existing tree geometry and leaf canvas. No map registry, real location, full city runtime or S25 FPS claim.
