# Tirana 27 · Career and Avatar Studio

## Side views

These are 416 × 416 WebGL inspection renders from the same four images of a character bundled with the project. Both fits used the same face landmarks. The views below show the reconstructed mesh in profile. The measurements use the calibrated photo angles, approximately −32° and +37°.

| Profile | Before | After |
| --- | --- | --- |
| 1 | ![Original first side](profile-1-before.png) | ![Fitted first side](profile-1-after.png) |
| 2 | ![Original second side](profile-2-before.png) | ![Fitted second side](profile-2-after.png) |

The ear check projects the outer mesh edge into each input camera and compares it with the silhouette at 37 rows relative to the cheek landmark. Errors use the model's millimetre scale. With the fitted scalp held fixed, the mean absolute error changed as follows.

| Ear | Front, before → after | Oblique, before → after |
| --- | --- | --- |
| Left | 1.38 → 0.91 mm | 3.32 → 0.81 mm |
| Right | 1.22 → 0.94 mm | 10.58 → 3.71 mm |

The right profile still has the larger residual. This fixture tests projection consistency. It cannot establish absolute accuracy on a real head. The fine cartilage surface is an anatomical estimate. The GLB round trip retained the two 64 × 96 ear textures and 1,052 UVs per ear.

Open **Profile → Create 3D Avatar**. Include both ears in the front view, turn about 30–45° to each side with both eyes still visible and use a plain contrasting background. Include the nape and collar in the rear view. Check each profile before saving. The inspector distinguishes a sampled ear texture from a frontal fit or an estimated ear. Existing saved GLBs retain their previous geometry until the player chooses to rescan.

### In the editor

The mobile component test uses four separate renders generated from the local Turi asset. The angle buttons in this run showed 34° and 33°. Each side should read its own source index. The neck and ear sampling labels can differ.

| Left | Right |
| --- | --- |
| ![Side photo 2](separate-map-Left.png) | ![Side photo 3](separate-map-Right.png) |

## Career

| Touch selection | Third-person view |
| --- | --- |
| ![Ali in the lobby](career-picker.png) | ![Ali in solo Career](ali-career.png) |

The local Chromium run mounted the application lobby and game components on their normal routes in a test router at 390 × 844 with software WebGL. Tapping Ali opened `/games/tiranastreets?mode=ai&activity=street-career&character=media-ali`. Both the selected identity and the loaded player body were `media-ali`. The game capture used fallback street finishes because the local test server missed four relative PNG URLs. It checks the selected character and camera. It does not measure phone performance.

In **Games → Tirana 27 → Career**, tap a portrait or use the list. The first option uses the enabled local avatar when available. Choosing Turi explicitly keeps the authored player. A role reserves its own place in the shared city roster so the player cannot meet a copy in another march. Returning from a city club uses the public character ID scoped to the account and browser tab.

The fitted actors use Turi's controller and movement cycles. Sixteen models have no finger joints. Their grips use a palm centre measured on the skinned hand and wrist alignment. The canonical Turi rig keeps its own finger animation.

## Reproduce the checks

Run from the repository root.

```sh
CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
npm --prefix webapp run test:navigation -- shared/avatarScanner TiranaStreetsLobbyNovember.navigation BlackwaterNovember.navigation careerCast.navigation CareerMarchGuests.navigation CareerDistricts.navigation --maxWorkers=1 --minWorkers=1
cd webapp
./node_modules/.bin/vite-node scripts/sample-career-soles.mjs --check
```

The offline check uses the 20 playable guests and the personal body that needs borrowed clips. It checks the lowest skinned shoe vertex on a flat plane for each cycle, then samples halfway between corrections. Across 3,738 baked samples the largest vertical error changed from 135.596 mm to 0.050 mm. The largest error at the 3,738 independent midpoints was 12.397 mm. These checks exclude uneven terrain, clip transitions and other pose layers.

After changing a body or source cycle, run the same script without `--check` to regenerate `careerSoles.json`, then run the check again. The browser reads the baked offsets when it creates animation clips.
