# Turi ground-contact cadence

This is an animation-only calibration of the original Turi Walk and Run clips in Tirana Streets. The asset, face, shape, uniforms, hands, skinning, motors, combat timing, control directions and camera are unchanged. Other playable skins and armed/custody/climb/vehicle behavior keep their prior playback policy.

## Measurement

The exact shipped GLB was imported in Blender 4.3.2 and sampled using Three's AnimationMixer with the same 1.78 m normalization and horizontal hip-translation removal used by the game. The two 2048×2048 base images (head and body), 768×768 normal maps and 512×512 packed metallic/roughness maps remain unchanged. Existing Turi head normal/UV seam preparation remains active; no new seam repair or visual texture verdict is implied by the successful import.

Contact spans sample each named ToeBase when both endpoints stay under 0.07 m. The reported drift is the mean absolute difference between the body velocity and the two authored plant-span averages, not a full-session render, visual quality score or guarantee of exact feet on uneven terrain.

| Motion | Game velocity | Previous plant drift | Calibrated plant drift |
| --- | ---: | ---: | ---: |
| Walk | 3.10 m/s | 1.64 m/s | 0.38 m/s |
| Run | 6.20 m/s | 1.09 m/s | 0.10 m/s |

Cadence caps avoid an unbounded playback rate. At the fastest sprint some slide can remain; a longer calibrated sprint stride would be a separate rig/retarget task. No third-party motion source or likeness replacement is included.

`node --test test/tiranaTuriGroundCadence.test.mjs` checks the shipped clip, bounded cadence and fallback. Device gameplay, rendered ground-contact appearance and texture close-ups have not been verified.
