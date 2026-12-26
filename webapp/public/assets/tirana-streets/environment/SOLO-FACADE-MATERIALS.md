# Tirana Streets solo: background shell photo materials

These generic photo-scanned surfaces supplement the modeled Tirana city and preserve its existing tint palette. They are not photographs of the modeled properties. No street-view images, real signs, people, or landmark photographs ship in this layer.

| Local derivative | CC0 source | Credits / represented width |
| --- | --- | --- |
| solo-myslym-facade-concrete-diff.webp | [Preconcrete Wall 001](https://polyhaven.com/a/preconcrete_wall_001) | Dimitrios Savva and Rico Cilliers / 4 m |
| solo-racing-facade-modern-concrete.jpg | [Concrete Tile Facade](https://polyhaven.com/a/concrete_tile_facade) | Charlotte Baglioni / 2.09 m |
| solo-racing-facade-light-stucco.jpg | [White Stucco 02](https://polyhaven.com/a/white_stucco_02) | Dimitrios Savva / 1.8 m |

[Poly Haven license](https://polyhaven.com/license), CC0-1.0. Each 512 px sRGB image was resized and recompressed from its 1K scan. These local bytes are identical to the prior Racing art pilot's reviewed derivatives but are installed only by the solo renderer. Original building geometry, windows, map coordinates, and collision remain unchanged. Accessible property meshes and dedicated landmarks retain their authored materials.
ccf2496384c27613186c0d5ec8836f95c26d6e0f2f9238be4608834f79ffb0c8  solo-myslym-facade-concrete-diff.webp
248347f1b04b1d85fb01fa903a5859bd82be8332e80cee696ab7aa15ab01c20b  solo-racing-facade-light-stucco.jpg
a0bb55a736c8e4d3cf7ec717e83e4aec6da042d5d18378ba793678a2984aad5e  solo-racing-facade-modern-concrete.jpg

## Ordinary city shell presentation calibration

The existing dark concrete-tile photo source is also used for the local derivative
`solo-racing-facade-modern-concrete-midgray.jpg`. It represents a generic
mid-gray concrete finish, not a photographed building. Its 1K color source is
Charlotte Baglioni's [Concrete Tile Facade](https://polyhaven.com/a/concrete_tile_facade)
([CC0](https://polyhaven.com/license)), official original JPEG MD5
`73a90c8d921e477164100855aad21bc6`. Resized to 512px with Lanczos, then
linear-luminance calibration `L'=0.85*(20L)/(0.85+20L)` with original chromatic
ratios and JPEG 92, no chroma subsampling. This preserves sampled surface detail
while avoiding an over-dark appearance in the existing city lighting. No
procedural surface content or location-specific photographic image is introduced.
Original darker derivative retained unchanged. New file SHA-256
`ad594d93190aa1516fdacd07e6f2fc9eb9494175c28d070d11121b0090d1c088`, 65,883 bytes.

The matching optional GL normal map `solo-concrete-tile-normal-512.webp` uses
that same CC0 Concrete Tile Facade material (Charlotte Baglioni). Verified
official 1K GL normal JPEG MD5 `1433f810643d6bcbf50abdaf98fe9022` (936,569 bytes).
Resized Lanczos to 512, normalized vectors, quantized to four code-value steps
and encoded losslessly as WebP. Angular quantization error against the
unquantized 512 derivative: 99th percentile 1.32°, maximum 1.56°.
SHA-256 `55e5d4c86190b74b7bd9b6a46c36d842bc2aa414ef1547867ef245df9f1048c5`,
244,650 bytes. Loaded only in supported manual High upon successful matching
photo ownership for the ordinary palette slot, using identical UV transform;
retired when leaving High. It adds one bounded linear texture (about 1.33 MiB
with mipmaps), not a fabricated height or 4K detail layer.

## Optional scanned white stucco relief

`solo-white-stucco-normal-512.webp` derives from Dimitrios Savva's [White Stucco 02](https://polyhaven.com/a/white_stucco_02) ([CC0](https://polyhaven.com/license)). The official 1K GL normal JPEG MD5 is `07670dfc9f6198642f621ad1aa5e3e08` (1,223,733 bytes). Resized using Lanczos to 512, renormalized vectors, quantized to four code-value steps and encoded losslessly as WebP. Angular error against unquantized normalized 512 source: p99 1.413°, maximum 1.858°. SHA-256 `42e32dd64cb44e17f0cacf1b10bdcc42e0809fc2b960cfa5f2551631dd2a0a22`, 314,604 bytes. It is shared only across the two ordinary, owned white-stucco color slots (3 and 7) using identical UV transforms under the existing supported manual High policy; retirement removes it with the already owned concrete normal. Adds one bounded linear texture (estimated 1.33 MiB mipmapped RGBA), no new geometry or location-specific imagery. The other palette shaders, default graphics and original color maps remain unchanged.


## Optional matching Preconcrete Wall 001 relief

`solo-preconcrete-wall-001-normal-512.webp` uses the same generic [Preconcrete Wall 001](https://polyhaven.com/a/preconcrete_wall_001) CC0 scan by Dimitrios Savva and Rico Cilliers. Official 1K GL normal JPEG MD5 `ec832c882c79b349f5163f43dd638b34` (178,759 bytes), SHA-256 `bed16af476b3fdbb50392c135ea22cf645d4541b03c3d197cfc112136ea2787e`. Matched official diffuse JPEG MD5 `f61addd99f2d1943c1caf5781ada3974` (208,699 bytes); current repo diffuse direct Lanczos grayscale correlation 0.97497, flip/rotate alternatives near zero. The 512 linear signed normal vectors were periodically padded, Lanczos resized, renormalized and encoded losslessly, preserving OpenGL Y+ orientation. The output is 250,090 bytes, SHA-256 `27b9940bb9ea87361b3a234d8ce911111e64aadc3407b97a37e886b58f1fab1a`; max unit length quantization residual 0.005782. It is offered only to the exact owned ordinary palette slot 2 with the generic central-relief marker on supported manual High, mild tangent strength 0.20. Existing slots 0, 1, 5 and other authored shaders, diffuse maps, geometry, collisions, locations and default graphics are unchanged; existing tile/white-stucco 0.45 and retirement behavior are retained. Adds one bounded approximately 1.33 MiB mipmapped linear texture. Not a 4K or location-specific photo layer.

## Near-wall response on manual High

On supported devices, the three matching CC0 normals above drive close-up
shading for ordinary concrete, tile and stucco walls. Tangent strength reaches
0.58, 0.80 and 0.94 respectively within 12 metres, easing back to the
original 0.20, 0.45 and 0.45 at 56 metres. The shader estimates local dry
roughness and pore shading from the filtered albedo and normal samples.
A soft contact shade falls away above the base of each wall. These are
lighting approximations. No measured roughness map, extra texture lookup,
geometry or full-screen pass is involved.

The existing device and data-saver limits apply. Entering High after loading
can now restore the matched maps to their original colour slots. Leaving
High releases them and restores the original material shader chain.


## Sunlight on frames and raised trim

The existing apartment and street glass shaders project their frame widths
onto recessed curtains using the sky direction and weather. This fades
at distance, under cloud and at dusk. The economy path skips it. The
outdoor reflection and interior light keep their own brightness.

On eligible central panels and streamed plaster, the sun direction and
wall gradients determine how far the sill and horizontal trim shade the
direct light. This fades out by 64 metres. On manual High the central
stone edging also attenuates the underlying wall grain and deep joints
using the same filtered scan samples. No new images, lights, mesh draws,
storefronts, openings or building heights are required.
