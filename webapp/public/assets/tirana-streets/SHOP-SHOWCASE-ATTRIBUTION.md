# Tirana Streets — shop showcase

- Retail case: [Glass display case with sliding doors, 3DAssets.dev](https://3dassets.dev/assets/indoor-market-hall-and-traders-glass-display-case-8f12ea4d), CC0-1.0. Creator reports AI-assisted authoring. Downloaded via the public asset page; SHA-256 `2db362851c302633149c03dec5dd8c8e2e25a424ac0a11a17bec8a3491b153fe`. The unchanged 72,840-byte GLB is self-hosted. Its geometry and materials are instanced five times and fit to the existing counter in the closed pose (8 batches, 8,320 triangles per room within 55m). No movement, animation interaction or new collision is enabled.
- The distant/default display is original geometry with the existing Poly Haven CC0 [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) diffuse map, credited with checksum in `environment/sources.json`. It stays usable when the model or texture fails to load.

One shared template handles all 15 active November walk-in shops. The floor, entrance, existing item displays and shop placement/collision are unchanged. This is an interior showcase update, not a citywide storefront, merchandise or purchase change. Real mobile appearance and frame rate are not yet verified.

Regression: `node --test test/tiranaShopShowcase.test.mjs` after installing webapp dependencies. It loads/decodes the actual GLB via Three.js while stubbing the unrelated catalogue, GLB network transport and flat texture download.
