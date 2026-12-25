# Ordinary facade finish v3 — scanned fired clay

Source: [Red Brick](https://polyhaven.com/a/red_brick), Rob Tuytel, Poly Haven. Official source is [CC0](https://polyhaven.com/license). Source files downloaded directly from https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/red_brick/ (diff, nor_gl, rough). No payment or external model. The exact source 4K maps are retained in the private authoring archive; runtime only contains two joint-free brick-face crops. Linear-luminance-normalized color and renormalized openGL normal RG plus roughness B are packed into a previously unused 256×256 slot; existing v2 used slots remain exact, with 16-pixel clamped gutters. Authored facade grout, trim, motifs, geometry, window and room light are preserved. Original 1024×768 paired atlas dimensions unchanged. v2 and v1 are retained for atomic fallback.

## Reproducibility receipt
```json
{
  "source": "https://polyhaven.com/a/red_brick",
  "author": "Rob Tuytel",
  "license": "https://polyhaven.com/license (CC0)",
  "originalWidthMetres": 1.4,
  "crops4K": [
    [
      1588,
      1700,
      2092,
      1808
    ],
    [
      2588,
      3112,
      3132,
      3224
    ]
  ],
  "runtimeFacePixels": [
    224,
    96
  ],
  "meanLinearLuminance": [
    0.1677080221598759,
    0.1487673911722349
  ],
  "maps": {
    "red_brick_nor_gl_4k.jpg": {
      "bytes": 16321943,
      "sha256": "6cb93c5ab52d773e4c48653f991600cf9811038a3cad6a606ef2866a649089ed"
    },
    "red_brick_rough_4k.jpg": {
      "bytes": 1586534,
      "sha256": "eb84e52a2d07c7d7c195ccc4556668972fa540d381fcc828e8d485ddf5c52484"
    },
    "red_brick_diff_4k.jpg": {
      "bytes": 13380210,
      "sha256": "85b7a5eadd14766126069a6ee0033873cbe96a4a09246e8d21226613028b739c"
    }
  },
  "atlases": {
    "color": {
      "oldBytes": 489984,
      "oldSha256": "739f862f98aa53521cc73b62044df7a1424c3be5bb676d4d72f2a50d65585810",
      "newBytes": 543786,
      "newSha256": "111e8dad7d3ef83bb3d5e14a559862cc92e58e82cc2659518d0e4fab207e2acb",
      "allOldUsedSlotsExact": true,
      "tileAndGutterExact": true
    },
    "response": {
      "oldBytes": 619164,
      "oldSha256": "63920c98f84a4ddd0e5d714af78ae2d3cecca8d0216e6b3f48858e9488da1fc5",
      "newBytes": 680690,
      "newSha256": "fb57b0164c9cd375acf8361294becde8237b437773ccbe5c98346748bb056e4b",
      "allOldUsedSlotsExact": true,
      "tileAndGutterExact": true
    }
  }
}
```
