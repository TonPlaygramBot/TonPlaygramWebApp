# Snake physical-layout validation (draft)

Version `snake-physical-v1` uses prevalidated authoritative layouts only for newly generated boards. Existing saved and started matches retain their exact snakes, ladders, dice reward maps and their original rendering path unless their map already matches a validated template. No server rule, stake, account, payout or multiplayer synchronization changes.

The default collector treatment is the selected cream travertine/bronze and muted sage/sand design. Existing customization IDs and non-default themes remain. Fifty legal tile centers are unchanged. The narrow final tread and apex platform are physical geometry adjustments; the pawn dimensions are unchanged. Two-/three-pawn visual offsets rotate only at cells 44/48 to avoid the neighboring upper tier. The collector uses continuous tapered carved snake meshes, textured rectangular rails, rounded rungs, in-gap links, rigid pawn paths, and the existing per-cell landing sound.

Offline deterministic generation:
- 27 online templates, 3 for each 6–8 × 6–8 counts; original server endpoint uniqueness and range constraints preserved.
- 94 varied local templates covering observed generated count pairs; 80 same-count adjacent fallback layouts for every nonempty 0–8 × 0–8 pair. No expensive runtime geometry search and no arbitrary fallback map count change.
- Encoded 1µm-local-quantized route controls revalidated after decoding. 201 layouts / 1,630 routes passed exact final rendered-mesh solid envelope checks against every non-endpoint tread, each tier and other jump props; 101 samples per route in normal and reduced-motion trajectories tested with the conservative largest procedural pawn footprint. This is a conservative collision proof for these layouts/shape, not proof for every external pawn model or arbitrary old map.
- 500 single/multi pawn placements and 500 pawn-pair conservative clearances; 49 standard hop paths sampled, no conflicts after apex trim.
- 1,000 isolated actual GameRoom constructor/serialization runs: all 27 online templates selected, immediate repeat avoided per count, legal counts and endpoints, saved/restored exact maps and layout ID, legacy unchanged.
- Earlier exact isolated landing-audio test: one cue per completed legal step, duplicate animation IDs suppressed, current mute/volume, no extra cue on completed special jump.
- Full JSX/TS/JS syntax checked. Full game host, S25 device, prototype pawn models, live online clients and arbitrary legacy route clearance remain unverified. Keep draft pending those checks; no deploy.
