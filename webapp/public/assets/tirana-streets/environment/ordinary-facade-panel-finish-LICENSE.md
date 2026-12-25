# Ordinary facade finish v4 — glazed ceramic and cement scan receipt

Sources: [Interior Tiles](https://polyhaven.com/a/interior_tiles) and [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009), Charlotte Baglioni, Poly Haven. Both [CC0](https://polyhaven.com/license). Original 4096² maps downloaded directly from official https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/{asset}/{asset}_{diff,nor_gl,rough}_4k.jpg. Joint-free face crops only; no source grout grid, geometry or mapped place used. Existing blue ceramic and sage cement panel tint, authored grid, trim, windows and geometry stay intact. Color is linear-luminance-normalized in shader; normal GL vector renormalized when resizing and packed RG; source roughness B. Both face interiors 224×224 with 16 px replicated gutters; previously empty two 256 slots used. All old used v3 pixels preserved byte-for-byte decoded, same 1024×768 atlas dimensions, no extra sampler. Prior v3/v2/v1 pairs remain independent fallback. Official 4K originals retained separately in private authoring archive. No paid assets.

## Reproducibility receipt
```json
{
  "sources": [
    {
      "source": "https://polyhaven.com/a/interior_tiles",
      "author": "Charlotte Baglioni",
      "license": "https://polyhaven.com/license (CC0)",
      "originalWidthMetres": 1.9,
      "crop4K": [
        1096,
        384,
        1624,
        944
      ]
    },
    {
      "source": "https://polyhaven.com/a/concrete_wall_009",
      "author": "Charlotte Baglioni",
      "license": "https://polyhaven.com/license (CC0)",
      "originalWidthMetres": 1.8,
      "crop4K": [
        1008,
        1504,
        2480,
        2560
      ]
    }
  ],
  "runtimeFacePixels": [
    224,
    224
  ],
  "meanLinearLuminance": [
    0.3586183823033036,
    0.32184841231128025
  ],
  "maps": {
    "interior_tiles_rough_4k.jpg": {
      "bytes": 9804336,
      "sha256": "3171a354e99fe01de11a5b027231c2a311cf00c63a0cbe5617877db967a38f1c"
    },
    "interior_tiles_diff_4k.jpg": {
      "bytes": 11617848,
      "sha256": "fbddc82b449e12ec7b570e46064d9ef24b9678d10cb843e3e977527fe395362f"
    },
    "interior_tiles_nor_gl_4k.jpg": {
      "bytes": 8378049,
      "sha256": "563f2abf6c22b5e8bc70736993308cc0702b7e1f7a328a6bd360eb33e4af3742"
    },
    "concrete_wall_009_rough_4k.jpg": {
      "bytes": 12626460,
      "sha256": "990b2bd0cf8c4f822efc08ac7859a873dd2aec38b5faf7ef05ae4442b2d9360c"
    },
    "concrete_wall_009_diff_4k.jpg": {
      "bytes": 10298378,
      "sha256": "97ded75cb0293d6cc77409468ab4a65e5e800eacfad8c48f9dcb1559d27d8fa9"
    },
    "concrete_wall_009_nor_gl_4k.jpg": {
      "bytes": 8771137,
      "sha256": "b5b4948205df5090065b4e3dbea08779704dfc170629c8f28639fba982001c33"
    }
  },
  "atlases": {
    "color": {
      "oldBytes": 543786,
      "oldSha256": "111e8dad7d3ef83bb3d5e14a559862cc92e58e82cc2659518d0e4fab207e2acb",
      "newBytes": 662408,
      "newSha256": "448828727a063619f490275ead45a859099420d34686c8fdb4b4b6efce40c9a1",
      "allOldUsedSlotsExact": true,
      "tileAndGutterExact": true
    },
    "response": {
      "oldBytes": 680690,
      "oldSha256": "fb57b0164c9cd375acf8361294becde8237b437773ccbe5c98346748bb056e4b",
      "newBytes": 848556,
      "newSha256": "dabf2d8ea2f1960f8c10d1980195b750a5624b75815e60fdc9546b96fe98b5af",
      "allOldUsedSlotsExact": true,
      "tileAndGutterExact": true
    }
  }
}
```
