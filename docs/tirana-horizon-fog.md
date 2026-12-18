# Match the city haze to the existing sky
Tirana 27 uses ACES in its browser renderer. In [Three.js r164's standard
mesh shader](https://github.com/mrdoob/three.js/blob/r164/src/renderers/shaders/ShaderLib/meshphysical.glsl.js#L219-L225)
fog is applied after tone mapping and output conversion. The sky passes its
base horizon through ACES, but the old fog used the unadjusted linear input.
The discrepancy makes deep haze lift away from the sky at night and gives
overcast/twilight skylines a different tint from the atmosphere.

Only the Tirana 27 city view opts into the corrected fog target. It tracks
the existing exposure through the r164 ACES fit, leaving the sky,
lighting, density, visibility range, geometry and camera unchanged.
Directional sun/moon glow and clouds are intentionally not painted onto
city meshes. No texture, render pass or postprocessing dependency is added.

Validation:
- Seven focused Vitest regressions around horizon color, shadow scheduling
  and wet-weather presentation pass.
- A WebGL color probe compared the exact sky base with a fully fogged
  mesh for clear, overcast, twilight, and night. Their largest per-channel
  discrepancies were 4, 13, 22 and 17 respectively before; zero after.
  Near-field samples and the sky itself were unchanged.
- Actual CityRenderer from a fixed position near Piramida, portrait
  Chromium/SwiftShader (390×844 CSS, 351×759 render buffer), scenery-only
  Battery profile: 501 draws and 615,403 triangles in both views; zero
  WebGL/page errors and zero missing assets. The correction is subtle
  and concentrated toward the skyline; this is not a phone benchmark.
