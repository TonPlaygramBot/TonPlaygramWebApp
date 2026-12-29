# TonPlayGram · Create 3D Avatar

Open **Profile → Create 3D Avatar**. Use your own photos with even lighting and a neutral expression. Review the result before enabling it in local Career.

## Hairline and neck fitting

Include the full crown, ears, jaw and upper collar against a plain, contrasting background. Keep the neck uncovered and leave a margin above the hair. In a collage leave this margin in **each** panel. For the nape include the back of the neck in the rear panel. A cropped file, shadows on the wall, hoods, long hair covering the neck or similar foreground and background colours can prevent a reliable outline.

- The scanner removes the measured pose from the frontal landmarks in object space while retaining the original portrait projection. It allocates more texture space to the cheeks near the ears.
- **From photo** fits the height above the forehead, samples colour, and drapes a masked strip from the hairline to the crown over the head. With side views it samples the visible temple on each side. The rear view still contributes the back texture. The fit models a close hairstyle. It cannot reconstruct loose lengths, individual strands, or hidden surfaces.
- **Neck** prefers the back view and falls back to visible skin beside and below the jaw. Twenty-one cross sections are checked against cheek colour and the silhouette. Only bounded width and colour summaries survive in the local model. Each of the three bodies adapts the neck between its original shoulder and head attachment points. Enlarged head previews show the fit on a standard collar. Inspect the chosen body in the live preview for its specific join.
- The editor shows which areas were sampled and which needed an estimate. Tap any angle to enlarge it. Hair presets can override the fitted crown before saving. Existing saves need a fresh scan for this information, since the studio does not store source images.

The following WebGL previews use the same four local renders of the bundled character as input. Each cell shows the 264 × 264 studio output converted to WebP at quality 94. The camera fits the model extents, which include the neck in the new version. Compare texture and profile continuity here. Apparent size will differ. They do not validate likeness on real people.

| Version | Front | Side | Other side | Rear |
| --- | --- | --- | --- | --- |
| e6ba6109 | ![](avatar-studio/old-0.webp) | ![](avatar-studio/old-1.webp) | ![](avatar-studio/old-2.webp) | ![](avatar-studio/old-3.webp) |
| db4ed033 | ![](avatar-studio/fit-0.webp) | ![](avatar-studio/fit-1.webp) | ![](avatar-studio/fit-2.webp) | ![](avatar-studio/fit-3.webp) |

## Earlier studio layout and supported inputs

| Front only | Four files | Four equal panels |
| --- | --- | --- |
| ![Front portrait](avatar-studio/front-input.webp) | ![Separate angles](avatar-studio/separate-input.webp) | ![Four panels](avatar-studio/collage-input.webp) |

- A single frontal portrait fits a face mesh and estimates a skull and profile surfaces. The four angle previews are orthographic renders of that same fit. They do not add measured depth.
- With three face views, turn about 30–45° left and right so both eyes stay visible. Relative camera pose, landmarks and visible cheek pixels refine depth and side textures. A strict 90° profile can fail this fit.
- An optional fourth photo of the back of the head contributes masked width and colour samples. Centre the head against a plain contrasting wall. Use this view to fit the nape as described above. Hair structure, ears and unseen features remain approximate.
- A collage can be a row, column or 2 × 2 grid. Choose the panel showing the back. The scanner checks that a face is absent there and orders the remaining three face views. A contact sheet with unequal panels or captions needs cropping first.

| Turi | Ready Player Me | City Operator |
| --- | --- | --- |
| ![Turi with one-view fit](avatar-studio/front-turi.webp) | ![Suit with one-view fit](avatar-studio/front-rpm-current.webp) | ![Operator with one-view fit](avatar-studio/front-operator.webp) |

The pictures show the real AvatarStudio and PlayerPreview components in a local Chromium harness. The source portraits are renders of the existing game model. No personal photographs or saved head files are included. Compare the [four-panel strip](avatar-studio/row-input.webp) with the [result using panel three as the back](avatar-studio/row-turi.webp). These checks do not establish a biometric match.

## Data flow and scope

- Opt-in, self-photos only. Raw photos are decoded in memory, not transmitted or added to Telegram profile/avatar data. TensorFlow weights and WASM are packaged at the same origin and loaded lazily only for a scan. Raw files are cleared on a successful scan. 
- Explicit save writes an embedded head-only GLB (maximum 8 MiB), an allowlisted body ID, garment palette choice and local Career opt-in to device-local IndexedDB, scoped to the existing owner/account key. The file cannot reference external resources or introduce animations/skeletons. No account merge, public profile data, remote avatar sync, third-party generation, or wallet changes.
- User can remove the saved avatar. It is not selected for multiplayer, NPCs, Royale, or other games. A saved model is private to this browser/account, not a cloud-backed identity.
- The three local bodies have independent bind-pose checks. Changing body or clothing reuses the saved head bytes. The Career loader verifies the selected local GLB by byte count and SHA-256. A missing alternative body falls back to the pinned Turi. Old saves use Turi. Unsupported head fits keep the original head. Only Turi exposes his existing wardrobe.
- The on-device WebAssembly path uses broadcast multiplication for the shipped mesh's three integer index outer products. The original model files stay unchanged. CPU fallback remains available.
- Browser-origin storage is not encryption or a security boundary against scripts executing in the same origin. Before live release, security/privacy review must include third-party SDK scripts (including any future ad SDK), local retention/deletion, informed consent, public policy and cross-account lifecycle. No personal samples or generated heads are committed.

## Checks

Earlier checks in Chromium with software rendering exercised the component at 390 × 844 and 360 × 800. Inputs included the front only, four separate views, a grid and a four-wide strip. Checks covered preview, body selection, local save, reload and deletion. These tests used a disposable local account scope. The public sign-in flow, a full Career session, physical phones, Telegram WebView, iOS and real-person likeness still need verification.

In the four-file run at 360 × 800, the editor reported **Crown sampled** and **Back sampled**. After scrolling the enlarged view to the top and allowing four frames to settle, the test counted zero `drawElements` calls over the next four frames on the offscreen preview canvas. Indexed draws resumed on scrolling back. This checks rendering suspension only.

The hair and neck smoke tests cover the front, separate files and a four-wide strip. In the separate-files case the test counts WebGL draws while scrolled offscreen, then scrolls back to check that rendering resumes. Set `AVATAR_CAPTURE_DIR` to an existing writable directory to save previews before and after reopening.

Run from the repository root with both sets of npm dependencies installed, plus Chromium for Playwright. Set CHROMIUM_PATH if using a system Chromium. The smoke test serves the component on loopback, generates the input angles in memory, and refuses external and non-GET requests.

```sh
npm --prefix webapp run test:navigation -- src/games/shared/avatarScanner/ --maxWorkers=1 --minWorkers=1
node --test test/tiranaCareerAppearanceGate.test.mjs test/tiranaCareerPlayerWarmup.test.mjs webapp/src/games/tiranastreets-november/turiWardrobe.test.mjs
node webapp/scripts/avatar-scanner/studio-smoke.mjs collage
node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
node webapp/scripts/avatar-scanner/studio-smoke.mjs front
```

Additional rig checks use esbuild to resolve the adapter's extensionless TypeScript imports before running Node.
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
