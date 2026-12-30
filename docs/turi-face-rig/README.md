# Canonical Turi: limited facial rig / local voice

The source model is the **existing approved** `CAREER_TURI` asset, SHA-256 `c99d2b79bfce81d707e347d39ed71fb143d347acedb1bd714ca0f4a6128870fa`. No alternate face, source photograph, original asset substitution, or external voice inference is used. The source GLB and rig remain unchanged. The optional immutable sidecar goes through size, geometry fingerprint and SHA-256 checks. It is only attached to the actual canonical head and not to a saved personal avatar. The sidecar checksum is `466856319a98136b08a6a3862482310bc2d5045e53c0ddb9d269ef06e29b4b3a`.

## Morph authoring

A neutral frontal render of the original textured skinned head was processed with the existing local facial landmark detector. 109 selected detected landmarks were raycast onto the actual head surface, then interpolated into the original mesh's raw vertex coordinate system. The included offline generator accepts JSON with `positions` (flattened canonical local vertex xyz), `indices` (canonical triangle indices) and `landmarks` (map from landmark index to an object with a measured `raw` xyz). Use only the matching canonical source; no underlying geometry or landmark dump is shipped.

Run `python generate_sidecar.py measured-neutral-head.json turi-face-rig.bin` in an offline tooling environment with NumPy. It computes localized, bounded displacements, checks triangle orientation at multiple intensities and representative combinations, quantizes to micrometres, and writes a sparse binary plus a numeric report. The authoring data and script are not required in the web client.

Ten independent closed-mouth targets: inner brow raise, brow down L/R, smile L/R, squint L/R, pucker, lip press L/R. The original closed mouth surface has fragmented/nonmanifold topology. **No open-mouth/jaw/teeth/tongue/independent eyeballs or full blinking/phoneme visemes** are claimed. These require a separately validated localized oral remesh and rig. The runtime will never invent missing shapes. The synthetic Edon Albanian voice is a temporary local dialogue voice, not a clone of the person's voice.

## Actual verification

- Rendering of the canonical rigged neutral matched its original render exactly (zero changed pixels). Six expression groups changed 875–2,841 pixels at the same pose and camera.
- Actual dense mesh: 130,154 vertices and 96,102 triangles; 40 target samples and 40 representative closed-lip blends passed orientation tests; worst nondegenerate ratio 0.422.
- Four actual Walk samples stayed finite with nonzero active expressions. GLB export/reimport (37,354,396 bytes) retained the 10 morphs, original 66 bones and Idle/Walk/Run. Export is diagnostic, not a new default game download.
- Sidecar transfer 185,806 bytes; position morph CPU allocation 15,618,480 bytes, estimated dense GPU texture 20,824,640 bytes (not Samsung-measured).
- Actual standalone Turi Voice Lab React/Three at 390×844 loads the approved source, sees 10 authored shapes, plays the bundled Albanian WAV and exposes manual shape/face controls; no browser errors.
- The Career host binds only the local canonical Turi, offers an explicit greeting in calm third-person free-roam, honors master mute and gameplay lifecycle. Actual full city host and mobile performance remain unverified; focused controller and mocked HUD evidence is not a full gameplay pass.
- Full production build, visual QA for many more angles/expressions, physical S25, and complete oral anatomy are release blockers. Revert this focused change to restore the original neutral asset and remove the new dialogue controls.
