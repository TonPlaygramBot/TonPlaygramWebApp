# Tirana street finish

Derived from the project's own deterministic `finishSVG` and `bicycleSVG` in
`../finishAssets.mjs`. The two sets preserve the 1024 and 2048 texture options
and the existing packed occlusion, roughness and metallic channels. Both city
renderers use the same files. These are authored patterns, not surveys.

Regenerate from the repository root after editing the artwork.

```sh
CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/bake-street-finish.mjs
node --test test/tiranaStreetDetail.test.mjs
```

The generator uses Chromium's canvas rasterizer and verifies that lossless
compression preserves every decoded RGBA byte. Browser versions may rasterize
antialiased edges differently. The first set was baked with Chromium 156.0.8078.79.
Vite fingerprints the images. Only the selected size is requested at runtime.
If the browser cannot load a file, the old SVG path remains available with a
readback-friendly canvas, which can produce slightly different edges.
