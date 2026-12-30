# Tirana 27 · Career and Avatar Studio

## One surface from the jaw to the shoulders

For the best fit, include the whole neck down to the collar, leave space above
the hair and use the same camera distance for all four photos. The angled
buttons match the measured photos. Use **L 90°**, **R 90°**, **Crown** and
**Chin** to check the silhouette in Shape, then switch to Photo to inspect
texture alignment. A straight side view already available in the first row
doesn't need a second button. The extra views rotate the reconstruction.
They cannot recover a hidden ear or skin under clothing.

| Profile in the editor | Jaw in the editor |
| --- | --- |
| ![Left profile with measured angles retained](socket-studio.webp) | ![View below the chin with a closed inspection base](socket-jaw.webp) |

### Matched captures

| Previous build | Updated build |
| --- | --- |
| ![Collar intersecting the jaw behind the beard](socket-profile-before.webp) | ![Profile with a continuous transition under the ear](socket-profile-after.webp) |
| ![Old crease across the nape](socket-back-before.webp) | ![Refitted back of the head and neck](socket-back-after.webp) |
| ![Previous wireframe around the nose and lips](detail-mesh-before.webp) | ![Local refinement around the nose and lips](detail-mesh-after.webp) |

These are local Chromium software WebGL tests using the bundled Turi model as
the source of all four images. The editor captures use a 360 × 800 touch
viewport. Each comparison uses the same landmarks, orthographic framing and
lighting in the head preview scene after GLB export and reload. The third pair
adds a diagnostic wireframe. Some hair and stubble still smear where the
photos meet. Surfaces in shadow and the upper crown remain estimates.

### What changed

* Fit the side camera roll jointly with the turn and tilt. Reduce the effect
  of isolated inconsistent landmarks after a stable fit. Localize silhouette
  corrections near the tangent so a single view cannot flatten the crown.
* Spend up to 3,072 extra vertices on curved facial features for sufficiently
  detailed images. Keep the outside edge and shared UV boundaries fixed.
* Use compatible front and rear widths with both side outlines to recover
  depth on the curved neck. Missing or inconsistent observations retain the
  anatomical estimate.
* At preview or attachment, replace the covered underside of the supported
  scalp grid with an opening. Match all 48 positions and normals to the top
  of the animated neck. Sample the actual scalp and neck UVs and fade the
  color correction over 16 mm. The head and neck keep separate draw meshes
  for rigid and skinned animation. The saved head remains reusable across
  bodies. Unknown topology retains the original collar. Detaching restores
  the source geometry.

### Measurements and checks

| Check | Before | After |
| --- | ---: | ---: |
| Mean absolute error in mid-neck half-depth, 9 synthetic elliptical sections | 3.83 mm | 0.48 mm |
| Worst error in the same sections | 8.46 mm | 0.93 mm |
| Mean outline residual in 40 held-out directions on the rendered fixture | 2.73 mm | 1.99 mm |
| Portrait triangles in the saved example | 14,368 | 19,048 |
| Whole head GLB in bytes | 1,164,968 | 1,268,528 |

The synthetic sections use the projected outline from four calibrated cameras
and measure half the front-to-back span 102 mm below the eye reference.
The outline check reuses the same four rendered views. Both measure model
space error. Accuracy on real people needs independent reference measurements.

After reopening the saved example, a local sweep checked the 48 boundary
points at 30 phases of Idle, Walk and Run on each of the three bodies.
All 12,960 point pairs agreed within 0.001 mm and no neck triangles inverted.
The regression suite includes a smaller sweep of the real rigs with a
generated test head and checks winding, area, edge pairing and disposal.

Run from the repository root with dependencies and Chromium installed.
Set `CHROMIUM_PATH` when using a system Chromium.

```sh
npm --prefix webapp run test:navigation -- shared/avatarScanner
AVATAR_SCAN_GRADIENT=1 node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
```

## Inspecting the face, ears and neckline

In Profile, open **Create your 3D avatar**. For a new scan, photograph the front,
both sides turned about 30–45° with both eyes visible, and the back. Keep
the expression neutral, ears clear and neck visible against a plain wall.
Double-tap an ear, cheek or the neck to centre that point at 3×. Double-tap
again or choose **Fit** to return. Photo, Shape and Mesh share the same view.
An existing saved head supports inspection. Scan again to update its geometry
and texture. The app does not retain the original input photos for rescanning.

| Front photo only, before | Same input after fitting to each temple | Four views, 3× in Avatar Studio |
| --- | --- | --- |
| ![Left ear partly inside the scalp](front-ear-before.webp) | ![Left ear with the fold exposed](front-ear-after.webp) | ![Inspection at the measured angle](detail-zoom.webp) |

The first two images show the same orthographic close-up of an estimated
ear. One frontal photo cannot measure a hidden profile. The third image is
the interactive inspector in Chromium at 360 × 800 with four separate inputs.

| High-resolution scan before | Same inputs after |
| --- | --- |
| ![Previous exported head in profile](highres-before.webp) | ![Updated exported head in profile](highres-after.webp) |

These profiles use the same lighting and camera after GLB export and reload.
The four source views were rendered from the bundled Turi model at 1300 × 1450.
The comparison reuses the detected landmarks. Neither test uses a real person's
photographs or a phone GPU.

* The 640 px silhouette still controls registration. Masked crops from the
  original image recover detail at the temple and ear. Each temporary crop is
  capped at 512 × 768. Missing data or unavailable readback keeps the existing
  lower-resolution sampling path. Both ear maps in this example went from
  64 × 96 to 96 × 144. The reloaded GLB grew from 1,138,864 to 1,164,764 bytes
  with 16,756 vertices and 32,968 triangles in both versions.
* The coarse and fine neck textures now both mask the lower ear, beard edge
  and shirt. In a synthetic three-view test the largest absolute channel error
  near those boundaries fell from 40 to 2, 39 to 3 and 40 to 0 respectively,
  on a 0–255 scale. Real lighting and occlusion can still leave a seam.
* The depth fit checks nearby landmarks and camera agreement before increasing
  relief. Fine triangles carry more weight when computing curvature at the
  eyelids and lips. The scalp seam and original front UVs stay fixed.

The table gives local depth RMS error in millimetres on synthetic surfaces.
Each test displaces a known feature, projects it into two tilted cameras
at −33° and +46° and checks points moved by more than 1 mm. With 3 px
of synthetic landmark jitter the nose test kept the baseline error of
1.538 mm. These fixtures measure the solver in isolation. They do not establish
millimetre accuracy on photographs.

| Feature without jitter | Before | After |
| --- | ---: | ---: |
| Nose tip | 1.524 | 1.193 |
| Lips | 0.884 | 0.457 |
| Outer eyes | 0.867 | 0.694 |
| Chin | 1.470 | 1.246 |

To repeat the local checks from the repository root with Chromium installed,
set `CHROMIUM_PATH` to its executable and run

```sh
npm --prefix webapp run test:navigation -- shared/avatarScanner --maxWorkers=1 --minWorkers=1
AVATAR_SCAN_GRADIENT=1 node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
node webapp/scripts/avatar-scanner/studio-smoke.mjs front
```

## Side light, ear depth and grounded drivers

| Left input angle | Right input angle | Nape |
| --- | --- | --- |
| ![Left 35 degree inspection](side-light-left.webp) | ![Right 32 degree inspection](side-light-right.webp) | ![Back inspection](side-light-back.webp) |

These are local Avatar Studio captures in Chromium with a 360 × 800 viewport.
The fixture renders four portraits of the bundled Turi GLB against the same
unevenly lit wall. The previous rear fit rejected the input. The revised scan
found four contours, both ears, the crown and neck texture from all four views.
The light estimate is for masking only. The original skin colours are sampled
from the input. The fit needs a plain background with visible margins.
Hair covering an ear or missing views still limit the result.

For a saved avatar, repeat the scan to get the new ear geometry. The joint
weights on the neck are applied when the personal head is mounted on a body.
No canonical head or saved photo is rewritten.

Local measurements used the same inputs before and after each change.

| Check | Before | After |
| --- | ---: | ---: |
| Mean ear outline error, left view | 0.638 px | 0.288 px |
| Mean ear outline error, right view | 1.591 px | 0.480 px |
| Minimum retained neck triangle area, Turi body | 8.43% | 23.20% |
| Minimum retained neck triangle area, Classic body | 2.98% | 25.79% |
| Mean absolute shoe height error, fitted drivers | 29.2 mm | 9.0 mm |
| Largest shoe height error | 165.2 mm | 35.7 mm |

* Ear error measures the projected rim of the closed mesh at 48 and 47
  matched rows of the original, evenly lit views. It measures agreement
  with those inputs. Real-face accuracy requires independent photographs.
  The test head stayed at 16,756 vertices and 32,968 triangles.
* The collar check sampled 120 phases each of Idle, Walk and Run on three
  GLB bodies. Triangle samples below 22% of rest area fell from 1,106 to zero.
  RPM kept its existing weights.
* The driving check used 21 fitted rigs, four cabin layouts, three steering
  angles and both feet. It measures the distance to the ankle anchor height
  after allowing for each shoe's sole. These are proxy targets. Shorter legs
  can rest behind the target along the floor instead of stretching. The
  largest setback was 28.5 cm on the right in the Golf GTI for venue-guest-16.

Run from the repository root with Chromium and both npm installs available.

```sh
AVATAR_SCAN_GRADIENT=1 CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
npm --prefix webapp run test:navigation -- shared/avatarScanner careerCast.navigation personalCareerAvatar --maxWorkers=1
```

## Profile fit and replacement of City Operator

| Local Chromium WebGL inspection | Previous | Revised |
| --- | --- | --- |
| Civilian, isolated street model | ![Previous civilian](civilian-legacy.webp) | ![Current civilian](civilian-current.webp) |
| First side, Studio scan | ![First profile before](profile-1-human.webp) | ![First profile after](profile-1-collar.webp) |
| Second side, Studio scan | ![Second profile before](profile-2-human.webp) | ![Second profile after](profile-2-collar.webp) |

The four-view fixture below is a rendered Turi model. On its two side views,
the RMS error of the rear outline against the source render went from 3.91
to 3.12 pixels and from 3.76 to 3.13 pixels at a common 250-pixel head
height (48 rows from 20% to 67%, aligned horizontally). These measurements
describe this fixture only. One portrait cannot determine the hidden side.
New scans blend the jaw with the neck below the ears and around the nape.

Studio ranks the three local rigs by visible neck-to-head width and, when
available, shoulder slope. Measurements stay in memory. The user can choose
another body, including when the pose or crop prevents a confident match.
Enabled local scans saved with the old operator body use Classic on read.
The original head file stays on the device. Old public player selections
resolve to Turi and archived Royale opponents to Field.

| Studio try-on, one-view fixture | Career, existing four-view save |
| --- | --- |
| ![Classic try-on](classic-studio.png) | ![Local Career in shoulder view](classic-career.webp) |

The 390 × 844 Career check used the real lobby, route and renderer in a local
Chromium SwiftShader build with no account backend. Seed a private enabled
four-view record with the old body ID `operator`, select **My avatar / Turi**,
then choose **Play / Continue Career** and switch from eyes to shoulder.
Check that only one personal head is mounted, the original face and beard
are hidden and the collar shares the player's skeleton. The optional
inventory endpoint was unavailable locally.

Run `node webapp/scripts/avatar-scanner/studio-smoke.mjs separate` and repeat
with `front` for one image. Set `CHROMIUM_PATH` for system Chromium.
Rebuild the street civilian from the two bundled CC0 sources with
`node webapp/scripts/build-tirana-civilian.mjs`. Its GLB drops from 1,058,784
to 515,944 bytes. In the isolated street draw, calls drop from 10 to 1 and
triangles rise from 6,634 to 9,734. The protest renderer retains separate
clothing panels. These are model measurements, not a city FPS benchmark.

## Side profiles, neck and low stance

| Chromium WebGL check | Main 9da651b2 | Human guide |
| --- | --- | --- |
| First side | ![Baseline profile](profile-1-calibrated.png) | ![Guided first side](profile-1-human.webp) |
| Second side | ![Opposite baseline](profile-2-calibrated.png) | ![Guided second side](profile-2-human.webp) |
| Deliberately corrupted landmarks | ![Spikes in the old surface](noise-before.webp) | ![Repaired surface](noise-revised.webp) |
| Norest, crouch on a flat diagnostic floor | ![Shoes above the floor](norest-before.webp) | ![Both soles grounded](norest-after.webp) |

The first two baselines matched the previous PNGs byte for byte. Both runs
used the same four local 520 × 580 Turi views from the studio fixture, pose
estimates and 416 × 416 inspection camera. The GLB round trip retained
16,756 vertices and 32,968 triangles. The changes apply when generating a
head. Existing saved heads keep their baked mesh. Each body rebuilds its
own neck on attachment.

* The 468-point face prior corrects isolated outliers before UV mapping.
  It checks triangle orientation after depth fitting. To repeat the noise
  test, add 0.011 to normalized frontal X and add 0.10 to Z for even indices
  or subtract 0.10 for odd indices at 1, 168, 323, 365, 234, 105, 93, 296,
  60, 291, 127 and 356. Compare the 468 positions after side fitting with
  the original clean result. RMS displacement fell from 12.096 to 0.887
  model mm, with maximum displacement down from 49.79 to 4.85 mm.
  The clean positions stayed identical. This measures stability under
  synthetic errors. Accuracy on real people remains unmeasured.
* To reproduce the head guide, sample the back of the Turi multi-view
  head in bind space at the eye-relative heights in `portrait.ts`. Use
  the centre of the head bounding box for Z and the eye line in
  `gameAdapter.ts` for Y. Take the most posterior vertex within 2.5 mm
  either side of each height. Scale the relative curvature to the fitted
  skull and neck. At 70 mm below the eyes, the clean scalp centreline
  moved from 90.00 to 76.18 mm behind the origin, meeting the 76 mm neck.
* The neck uses softened horizontal sections of the bundled Ready Player
  Me head. The texture projection follows the same shape with an inverse
  lookup. For the `neckWrap` round trip at 3 widths, 33 heights and 129
  angular samples each, the worst horizontal miss on a 320-pixel atlas
  went from 11.58 pixels with the previous circular projection to 0.13.
* The pose comparison uses the Norest GLB and Career motion controller on
  a test floor. Across 20 guests and the personal Ready Player Me body,
  the resting crouch gaps changed from 12–96 mm to 0–3 mm, rounded.
  Up to 9 mm of shoe penetration remained at extreme step extension.
  The original Turi model, movement calibration and Royale remain intact.

Run the checks from the repository root with the webapp dependencies installed.

```sh
npm --prefix webapp run test:navigation -- shared/avatarScanner careerCast.navigation FirstPersonBody.groundMotion --maxWorkers=1 --minWorkers=1 --testTimeout=60000
CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/avatar-scanner/studio-smoke.mjs separate
```

## Registered ears and jaw detail

The two baselines below match the renders from `3bba4ac1` byte for byte.
Both runs reconstructed the same four local views of Turi with the same
landmark coordinates. These are 416 × 416 inspection renders in Chromium
using software WebGL. The original character asset is unchanged.

| Profile | Previous fit | Calibrated fit |
| --- | --- | --- |
| 1 | ![Previous side 1](profile-1-after.png) | ![Current side 1](profile-1-calibrated.png) |
| 2 | ![Previous side 2](profile-2-after.png) | ![Current side 2](profile-2-calibrated.png) |

The ear fit follows the rays of the front camera into the corresponding
oblique view. It requires a reliable camera pair and consistent silhouette
samples. A missing view, low baseline or unreliable ear falls back to the
previous fit. The projection check uses 37 rows per ear in each view.

| Mean absolute contour error, model mm | Front | Oblique |
| --- | --- | --- |
| Left | 0.91 → 0.25 | 0.81 → 0.39 |
| Right | 0.94 → 0.20 | 3.71 → 0.70 |

The lower jaw now follows the tangent of the fitted face. Only a narrow
band of the shell moves, with a limit of 3.5 mm at the jaw and zero change
at 20 mm from the edge. To measure the crease before shading, compare
the area-weighted portrait normal with the cross product of the rim tangent
and the direction to the next scalp ring. For landmarks 14–17 along each
side of the oval, including the intervening subdivisions, the mean angle
fell from 44.06° to 5.06°. The side texture now extends under the cheek
where the image mask supports it. The lips and central chin stay frontal.
The GLB round trip retained 16,756 vertices and 32,968 triangles.

These are consistency measurements on one synthetic subject. Hair,
shadows and occlusions can still hide the edge of the ear. An unobserved
surface, including the underside of a beard, remains an estimate.

## Earlier side-view baseline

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

### Iris Kola in this revision

The 390 × 844 Chromium test tapped **Iris Kola** in the lobby and
opened `/games/tiranastreets?mode=ai&activity=street-career&character=venue-guest-7`.
The solo scene loaded `iris.glb`. Both the selected and loaded body IDs were
`venue-guest-7`. A forward input moved the character about 1.28 m. The
parked car filled the lower view at close range. This capture is from a
second launch in third person before moving towards the car.

![Iris Kola in Career, before approaching the parked car](iris-career.webp)

The test router mounted the app's lobby and game components with local
assets and software WebGL. The two officer models that timed out or were
cancelled kept their fallbacks. Physical phone performance and rider
poses during live driving still need visual checks.

### Previous run with Ali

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

## Career motion and vehicle contacts

The offline check uses the 20 playable guests and the personal body that
borrows Turi's clips. It measures the lowest skinned shoe vertex against a
flat plane during Idle, Walk and Run. The previous uniform curves missed
the ground by up to 12.397 mm halfway between samples. Subdividing the
intervals where support changes retained all 3,738 original keys and
added 1,504 vertical corrections. The new maximum at the midpoints is
0.350 mm. Sampling seven times per interval gave a maximum of 0.421 mm
over 36,694 probes. The largest error at the 5,242 keys is 0.050 mm.
The JSON costs 3,354 extra bytes with Node's default gzip compression.
These checks exclude uneven terrain, clip transitions and other pose layers.

The driving test includes Turi as well. It samples both hands on a city
car at four steering positions and on the actual Lana watercraft grips
at three speeds and bank angles. The palm markers must stay within 2 mm
of the targets, with a weighted hand vertex within 33 mm of each centre.
These are separate checks. Neither measures individual finger contact.

Three riverbank positions at 11.45 m from the channel centreline failed
the existing collision check. The new dry points at 15 m allow a clear
approach from the street and preserve the moorings. To check boarding,
braking, dismount, blocked exits and reload, run this from the repository root.

```sh
node --test test/tiranaLanaJetSki.test.mjs test/tiranaLanaWatercraft.test.mjs
```

After changing a body or source cycle, run the same script without `--check` to regenerate `careerSoles.json`, then run the check again. The browser reads the baked offsets when it creates animation clips.
