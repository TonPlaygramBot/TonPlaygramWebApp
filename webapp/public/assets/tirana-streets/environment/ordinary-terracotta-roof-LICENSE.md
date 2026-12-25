# Ordinary terracotta roof material — scanned source receipt

Source: [Roof 09](https://polyhaven.com/a/roof_09), Rob Tuytel, Poly Haven [CC0](https://polyhaven.com/license). Official original 4096² diffuse, normal GL, roughness JPG files from https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/roof_09/ (exact checksums below). Original represented surface width 4 m. No property models, roof geometry, location data or external images beyond the CC0 material. Matched maps downsampled Lanczos to 512², normal vectors renormalized and RG packed with roughness B. Both maps lossless WebP. Runtime scan color mean normalized to the existing procedural clay neutral tint, actual scan variation preserved. Existing local metre UV, base hue, ridges, eaves, glazing and slope geometry unchanged. Visual mask adds one byte per vertex. Optional pair starts only when relevant roof material is compiled on supported WebGL2 highp >=16 samplers; both maps must decode and validate together. Old 128² procedural texture remains fallback, all texture ownership local to material. +753,098 encoded bytes, approximately +2.667 MiB for two RGBA8 512² mip chains when ready; no increased draws/triangles. Official 4K sources retained privately. No paid service.

```json
{
  "source": "https://polyhaven.com/a/roof_09",
  "author": "Rob Tuytel",
  "license": "https://polyhaven.com/license (CC0)",
  "physicalWidthMetres": 4,
  "runtimeSize": [
    512,
    512
  ],
  "sourceLinearMeanRGB": [
    0.2549396982048351,
    0.18660195626557494,
    0.1301664952452921
  ],
  "roughnessMean": 0.752023001278148,
  "maps": {
    "roof_09_nor_gl_4k.jpg": {
      "bytes": 3441433,
      "sha256": "220c576131fc03772f8fa9cb34ae31590f4168479987783d13801489c2784d37"
    },
    "roof_09_rough_4k.jpg": {
      "bytes": 6425399,
      "sha256": "766adf51e5952bf008902cc1a16d626f3b9253b6ddc5b54eb6cfc0610432ea77"
    },
    "roof_09_diff_4k.jpg": {
      "bytes": 7001399,
      "sha256": "a6171897fe39105d29fcd8478e8e16bd2562f9125e04b62aafcaa0392cf58968"
    }
  },
  "runtime": {
    "ordinary-terracotta-roof-color-v1.webp": {
      "bytes": 366032,
      "sha256": "f878c12b7fb411674b2b44d2e693df53952500ad37e682bbc58d0436c12f27cd"
    },
    "ordinary-terracotta-roof-response-v1.webp": {
      "bytes": 387066,
      "sha256": "ebb4e279b15c23f098d5ba3a7daf143ee799f8d74f82242f9f542c56e9a939a3"
    }
  }
}
```
