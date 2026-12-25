# Ordinary facade granite plinth — source and atlas receipt

- Source: [Granite Tile 03](https://polyhaven.com/a/granite_tile_03), Charlotte Baglioni, Poly Haven, [CC0](https://polyhaven.com/license).
- Only the diffuse, normal GL and roughness photographs are used; no models, buildings, location geometry, or furniture are imported.
- Official 4K source URLs:
  - https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/granite_tile_03/granite_tile_03_diff_4k.jpg
  - https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/granite_tile_03/granite_tile_03_nor_gl_4k.jpg
  - https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/granite_tile_03/granite_tile_03_rough_4k.jpg
- Crop coordinates in all three original 4096² textures: x=[1450,2650), y=[250,1450). This is a joint-free 1200² interior of one stone tile, not the photographed grout grid. It preserves existing authored mortar and geometry. At the listed 1.8 m source width its crop spans 0.52734375 m.
- Resample the common crop with Lanczos to 224². Normalize averaged GL normal vectors before packing R/G with source roughness in B. Existing paired v1 atlas decoded pixels occupy the bottom 1024×512 unchanged, with the new 224² tile and 16px clamped gutters in the upper left unused 256px band. Lossless WebP; old decoded pixels and tile/gutters checked bit identical to input. Existing v1 files remain the missing/invalid-source fallback.
- Runtime: paired 1024×768 atlases replace the old paired 1024×512 maps only when both validate. No added sampler, draw or mesh; +445,586 encoded bytes, +2.667 MiB approximate RGBA8 mip allocation for the pair. No change to named/reviewed/door/painted stone class geometry or simulation.
- Full 4K source is separately retained, not sent to players. No cost.

```json
{
  "source": "https://polyhaven.com/a/granite_tile_03",
  "license": "https://polyhaven.com/license (CC0)",
  "author": "Charlotte Baglioni",
  "crop4K": [
    1450,
    250,
    2650,
    1450
  ],
  "sourceWidthMetres": 1.8,
  "cropWidthMetres": 0.52734375,
  "runtimeInteriorPixels": 224,
  "meanLinearLuminance": 0.11131293885646111,
  "maps": {
    "granite_tile_03_nor_gl_4k.jpg": {
      "bytes": 12695908,
      "sha256": "2d4f250da779592e72e774b862bfa257cfa8dbbc07ee6e7da522a3ef81da4a12"
    },
    "granite_tile_03_rough_4k.jpg": {
      "bytes": 5647502,
      "sha256": "270225010cb8d55944412391921de3df423ab380e03fd3f67c480056ac7b3cb1"
    },
    "granite_tile_03_diff_4k.jpg": {
      "bytes": 14718765,
      "sha256": "beba3c0bf8a15c99d5e711ab21ce8573527f5e4ef38498a182cc785ce0c20596"
    }
  },
  "atlases": {
    "color": {
      "oldBytes": 127040,
      "oldSha256": "0de360516cb7918e4f5e6d8581e7989fafdacecccdcb04c0628a9c4fbd26926a",
      "newBytes": 489984,
      "newSha256": "739f862f98aa53521cc73b62044df7a1424c3be5bb676d4d72f2a50d65585810",
      "oldDecodedPixelsExact": true,
      "sourceAndGuttersExact": true
    },
    "response": {
      "oldBytes": 536522,
      "oldSha256": "53cbdc5637042a11b318bf5804a117322e027edf1e2442da34d80d44c3fe6564",
      "newBytes": 619164,
      "newSha256": "63920c98f84a4ddd0e5d714af78ae2d3cecca8d0216e6b3f48858e9488da1fc5",
      "oldDecodedPixelsExact": true,
      "sourceAndGuttersExact": true
    }
  }
}
```
