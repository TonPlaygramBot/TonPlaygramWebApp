# TonPlayGram personal 3D avatar — staged integration

The existing three-photo Scanner v2 source supplied by the owner is integrated into the authenticated Profile's Create 3D Avatar dialog. It uses the application's actual, pinned Turi B Hija body, skeleton and existing wardrobe (original/navy/olive/stone, with existing entitlement checks). It does not ship the scanner's sample body assets or example photos. The three views reconstruct the face geometry and texture; the scalp, ears and hair remain approximations. This is not a 360° body scan, facial identification, liveness verification, or a claim of AAA photographic likeness.

## Data flow and scope

- Opt-in, self-photos only. Raw photos are decoded in memory, not transmitted or added to Telegram profile/avatar data. TensorFlow weights and WASM are packaged at the same origin and loaded lazily only for a scan. Raw files are cleared on a successful scan. 
- Explicit save writes an embedded head-only GLB (maximum 8 MiB), garment palette choice and local Career opt-in to device-local IndexedDB, scoped to the existing owner/account key. The file cannot reference external resources or introduce animations/skeletons. No account merge, public profile data, remote avatar sync, third-party generation, or wallet changes.
- User can remove the saved avatar. It is not selected for multiplayer, NPCs, Royale, or other games. A saved model is private to this browser/account, not a cloud-backed identity.
- The local Career renderer uses the existing approved Turi rig and mounts the generated head after cloning the actor, without replacing the body, animations, colliders or gameplay. Unsupported rigs/load failures restore canonical Turi. The first-person transition hides the new head; a local optional-load deadline protects city startup.
- Browser-origin storage is not encryption or a security boundary against scripts executing in the same origin. Before live release, security/privacy review must include third-party SDK scripts (including any future ad SDK), local retention/deletion, informed consent, public policy and cross-account lifecycle. No personal samples or generated heads are committed.

## Tested

1. Actual pinned Turi GLB SHA-256 c99d2b79…; 66-bone rig and 72 CPU sampled frames across Idle, Walk and Run. Source's adapter verifies exact material/mesh topology and refuses other rigs.
2. Three isolated mount/visibility restoration, animated bind and invalid-rig tests.
3. Actual CPU TensorFlow detector and reconstruction using the source package's demo three-view images (not committed). Angles -29°, 3°, 34°, changed depth 2.55 mm; both side photographs affect the texture. Rejected missing/repeated view sets. The actual reconstructed head exported and reloaded via GLB using CPU canvas shims: 473,144 bytes; dimensions 18.5 × 24.2 × 23.6 cm. The reloaded scanned head then attached to the actual Turi body for another 72 animated CPU frames; first-person hide/show and detach passed.
4. Three isolation/consent-storage schema and GLB size/external-resource policy tests.
5. Targeted Vite production build of the actual AvatarStudio component and real PlayerPreview compiled; external-asset inventory of the scanner source and emitted build discovered zero externally hosted asset URLs. Full application production build, actual on-screen preview/save/reload, integrated Career gameplay and Galaxy S25 Ultra remain unverified. Browser binary was unavailable in the isolated test runner. Do not merge/deploy solely from this report.

For local regression checks:
```sh
cd webapp
npx vitest run --config vitest.navigation.config.mjs src/games/shared/avatarScanner/avatarScanner.navigation.test.ts
npx esbuild scripts/avatar-scanner/adapter.test.mjs --bundle --platform=node --format=esm --packages=external --outfile=scripts/avatar-scanner/adapter.run.mjs
node --test scripts/avatar-scanner/adapter.run.mjs
npx esbuild scripts/avatar-scanner/rig.mjs --bundle --platform=node --format=esm --packages=external --outfile=scripts/avatar-scanner/rig.run.mjs
node scripts/avatar-scanner/rig.run.mjs public/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb
```

## Next release gate

Verify the actual profile route, three acceptable shots, consent, save/reload, deletion/account change, body/neck skin-tone fit with diverse head geometry, real first/third-person and cockpit transitions, wardrobe selection, on-device sustained performance and full Render build. Then add additional existing bodies, using separate verified skin/material/head joint profiles and game-specific pose/first-person constraints. Do not guess a head mount for a model with a different skeleton or bake a duplicate generated body.
