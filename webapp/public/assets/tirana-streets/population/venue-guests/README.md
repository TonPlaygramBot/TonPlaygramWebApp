# Neutral leisure guest pilot

Seven model files generated from owner-approved likeness reference sheets with
Rodin v2.5; owner confirmed likeness permission and the seven-model generation
budget on 28 December 2026. The generated source GLBs are preserved separately.
These are derived mobile meshes, not independently verified scans or accurate
height measurements. The public presentation uses anonymous guest IDs only.

Each derivative has one material, three maps, a 22-joint body skeleton, and
at most 44,000 triangles. Base color kept at 2048, normal/metal-rough at 1024.
Weighting uses individual front/profile landmark fitting, heat bind, and
watertight temporary envelope transfer where heat binding failed. No fingers,
face morphs, contact animation or interactive movement verified.

Scope: one non-targetable, non-interactive visual guest on a peaceful local
leisure site, loaded only with manual High settings and a capable browser.
No police, protests, weapons, combat, game avatar selection, simulation state,
or player identity changes. Existing Turi and all ordinary NPCs are untouched.

Verification: seven GLBs were rendered in Blender from actual mesh data; 35
provisional body pose probes (five per model) had finite deformation, but five
models exhibited a few localized stretched edges. Therefore walking is not
admitted. The scene uses only bounded idle head/chest motion. The pinned Three
0.164.1 GLTFLoader loaded all seven in a Node fixture with image-size stubs;
weights normalized to within 0.000000053, one skin each, 60 animation updates
per guest, and hide/dispose were checked. The policy suite verifies asset hashes,
size/triangle limits, safe scope and rejected placement. Run from webapp:

    node --test src/games/tiranastreets-november/street-career/city/venueGuestPolicy.test.mjs
    node --experimental-strip-types src/games/tiranastreets-november/street-career/city/venueGuestLoader.qa.mjs

Hold as draft: full Career renderer/map placement, visual/frame profiling and
production build remain unverified. Local Chromium executable was unavailable.
No physical Samsung test. Do not merge until those checks pass.
