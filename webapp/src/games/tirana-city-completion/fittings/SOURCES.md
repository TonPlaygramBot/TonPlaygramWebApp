# Tirana 27 · Career street fittings

Retrieved 2026-12-30. All four inputs come from [Poly Haven](https://polyhaven.com/license) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The files in inputs.json pin the individual public asset URLs and SHA-256 digests. These are reference finishes for generic hardware, with no inference about the actual material or colour of a particular Tirana address.

| Source and author | Runtime use |
| --- | --- |
| [Rollershutter Door](https://polyhaven.com/a/rollershutter_door) · MP | Left third of leaves.webp on narrow closed shop bays, including door panels |
| [Rollershutter Window 01](https://polyhaven.com/a/rollershutter_window_01) · MP | Right two thirds of leaves.webp for wider display shutters |
| [Modular Metal Gutter](https://polyhaven.com/a/modular_metal_gutter) · Maxim Domnin | Straight section on existing zinc downpipes on ordinary buildings |
| [Blue Painted Planks](https://polyhaven.com/a/blue_painted_planks) · Rob Tuytel | Grain and roughness of the hinged wooden shutters on eligible ground-floor windows |

Run `node webapp/scripts/bake-tirana-fittings.mjs /path/to/download-cache` from the repository root after installing webapp dependencies. The command reads four surfaces and three 1K glTF models and uses the existing Sharp dependency. Baking uses a front depth buffer, authored UVs and occlusion. Graffiti meshes and model backgrounds are excluded. The WebPs contain sRGB colour and linear roughness in alpha. Existing game meshes keep their scale, movement, collision shapes and entrances.

The renderer loads each finish on demand for nearby Career batches. No Poly Haven connection or external keys are needed during gameplay. Economic quality, unavailable textures, open storefronts and other modes retain their previous paint and metal treatment. Each active material uses at most one additional sampler. No extra geometry or lighting pass is required. To disable, omit the Career detail flag supplied to ShopWindowLayer and FacadeCompletionLayer for fittings.
