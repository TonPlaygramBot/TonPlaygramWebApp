# Tirana 27 driver-eye and ordinary traffic review

Based on the owner's 4.6-second reference clip: driver-eye view, left-hand steering ring, independent brake and accelerator controls, instruments visible at the dashboard. The clip was a visual reference only, not a source of game assets.

## Candidate

- Actual Career renderer retains original driver seat and terrain orientation. Added aspect-dependent cockpit framing using existing steering-hub sockets; no changes to vehicle physics, walking camera, saves, or automatic transmission. Manual look remains additive, the open-vehicle lens is unchanged. Original vector wheel/pedal icons use the existing captured pointer controls.
- Restores the Mercedes S65 model's original instrument digits/screens and separately bounded driver door trim (Object_28); excludes the opaque windshield and broad exterior batch. Dashboard pictures are the original authored materials, not live instrumentation: actual speed/gear remain the live HUD. Other model-specific dashboards require a model-specific inspection.
- Unique session-scoped fictional AL-format registrations use a dedicated traffic-ID range and collision-resolved other actor IDs; original model assets are unchanged. Visible within 45 metres or for the selected car. 21 prefit faces measured across 11 existing GLBs; rear-only Bugatti. Paint colors only use seven verified isolated untextured body material sets. No changes to originals or service vehicle liveries.
- No new vehicle imported. Five models lack verified model-specific cockpit geometry, other authored cabins still need full visual quality checks; no licensing rights assumed for new models.

## Evidence

- Six Node tests: 77 camera projections over 11 models and seven viewports; manual look, open-vehicle lens, isolated Mercedes material masks; 5,131 unique registrations; actual model material and plate bounds.
- Detached Chromium UI fixture, actual MovementStick and DrivingPedals with mock input receiver: 390x844, 320x568, 844x390 and 1064x766; simultaneous steering and gas, release, brake/reverse, left-handed swap and on-foot reset. This is not a complete Career route test.
- Detached actual Three.js r164 cockpit scene fixture used original Mercedes and Ford GLBs, original DriverInterior, and the exact steering constants isolated from unrelated city dependencies. Mercedes at 1064x766: 8 draws/35,886 triangles (old), 20 draws/42,432 triangles (new); original dashboard gauges and door trim are visible in new render. No whole-city, GPU frame-time, mirror reflection or handset claim.
- Dense offline actual Draco mesh plate fit: 567 rays over 21 surfaces, no misses/penetrations, positive measured clearance (1–74.8 mm). Real Three resource lifecycle check: cloned paint, merged plates, local texture and disposal.
- Changed TS/TSX syntax transpilation passes. Full production build, real enter/drive/exit, thermal/FPS and physical S25 are still required before release. This is an isolated draft, not a deployment.

Further assets: Toyota model in reference not identified precisely. Existing collection attribution retained. Candidate Golf Mk5 CC BY exterior scan has no verified original interior; Passat B8 CC BY listing has unverified source provenance; no imports. Free generic publisher download endpoints returned warning placeholders rather than models; no bypass. Existing Golf GTI Standard rights still need separate verification for commercial redistribution.
