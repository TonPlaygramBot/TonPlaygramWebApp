# Tirana Streets — fictional shop showcase

The November walk-in shops share an original display-counter mesh (brushed frame, timber cabinet, fabric liner and low-cost tinted glass). The cabinet reuses the already shipped Poly Haven [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) CC0-1.0 material (diffuse map); provenance and checksum are recorded in `assets/tirana-streets/environment/sources.json`. The texture stays same-origin and loads once near a shop. No third-party display-case model is bundled. This is an interim visual improvement, not a claim that the requested source showcase model was obtained or installed.

The four material batches are shared across the fifteen cloned shops. The storefront/open entrance, floor, existing display stock, positions, and collision are unchanged. The display geometry stays inside the former counter collision envelope. A real handset visual check is still required.

Regression: `node --test test/tiranaShopShowcase.test.mjs` from repo root after installing webapp dependencies. The focused test instantiates the actual Three.js geometry and material constructor; unrelated weapon models and network texture decoding are stubbed.
