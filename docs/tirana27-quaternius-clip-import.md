# Shared authored Battle Royale sidearm presentation

Imported three animation clips from the **Standard** Quaternius Universal Animation Library GLB: `Pistol_Idle_Loop`, `Pistol_Aim_Neutral` and `Pistol_Reload`. Original license: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), included in the [author's distribution](https://opengameart.org/content/universal-animation-library). See also the [author's pack and viewer](https://quaternius.com/packs/universalanimationlibrary.html).

Only six local upper-body rotation tracks per clip are stored, as sampled rest-relative quaternion deltas. The Standard neutral Aim is a nearly static authored pose; the game blends to it rather than pretending it has an active transition track. No source mannequin mesh, fingers, item, camera, root motion, audio, hit logic or weapon mechanics are imported. The extract script hashes the exact upstream input and reproduces the committed data without guessing clip names.

- Turi: local Royale first-person sidearm view, before the existing hand contact solver; aim and reload use the current game's visual phase. Other item groups, camera, Career and Online do not change.
- AI: City Operator rival with sidearm only. Idle/Aim use the same authored layers; the reload clip contributes an attenuated visual settle during the existing arcade recovery beat. This is not a new NPC ammo/reload system.
- Real assets to test: Turi and City Operator GLBs, finite mapped-joint animation for all three clips, existing held prop checks, and a Royale entry bundle. A physical device or rendered all-state side-by-side check is separate.

## Next free authored motion candidates

The same Standard GLB contains `Crouch_Idle_Loop`, `Crouch_Fwd_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Interact`, and `PickUp_Table`. Prioritize full-body crouch/walk with foot locking, then supply interaction. Test close and distant NPC rigs independently. Keep current action durations, traversal physics and camera. Import only the few tracks needed by the feature; do not ship the full source file to mobile.
