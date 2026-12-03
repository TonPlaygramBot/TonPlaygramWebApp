# Tirana Streets city-mix audio (v2)

Three new audio files total 116,466 bytes. The game loads these only after existing Web Audio unlock and serves them from its own origin. The v1 bank and the radio are unchanged. When a new asset is unavailable, existing sound stays in place or a simple presentation-only cue plays for newly audible markers.

| Shipped file | Source material | Original CC0 publisher |
| --- | --- | --- |
| motor-idle.wav | `loop_0.wav`, mono vehicle loop cut from a public-domain recording | [domasx2, racing car engine loops](https://opengameart.org/content/racing-car-engine-sound-loops) |
| motor-drive.wav | `loop_3_0.wav`, a second pitch from the same recording | [domasx2, racing car engine loops](https://opengameart.org/content/racing-car-engine-sound-loops) |
| game-cues.mp3 | `swish-9.wav` (movement) | [artisticdude, Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) |
| game-cues.mp3 | `metalClick.ogg`, `metalLatch.ogg`, `cloth3.ogg` | [Kenney, RPG Audio](https://kenney.nl/assets/rpg-audio) |
| game-cues.mp3 | `sfx100v2_hit_01.ogg`, `sfx100v2_hit_03.ogg`, `sfx100v2_metal_hit_02.ogg`, `sfx100v2_glass_01.ogg`, `sfx100v2_thunder_01.ogg` | [rubberduck, 100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) |

Downloaded on 2026-12-03 via the source-credited [Border Run pinned mirror](https://github.com/yashimosh/border-run/tree/38d6afa442a06bbd414f21ac05c0f1b4d08bd705/public/sfx/engine) and [pinned sound-library index](https://github.com/kaomei/stickman-video-director/blob/c52c8d1d54d12b16d22260a1b70a33e23c822a3c/skills/directing-stickman-videos/assets/b-audio-library/INDEX.md). Publisher licenses were checked against the original source listings. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode).

Motor files: resampled to 24 kHz PCM mono to avoid codec gap at loop boundaries, with a 15 ms cosine seam crossfade and normalized peak headroom. Both loops are generic, not a recording or model of any particular vehicle selected in game. Effects: high-pass, headroom, fixed mono sprite slots. The long game effect combines neutral impact Foley and a shortened weather-thunder tail, not a recording of weapons, explosives or real incidents. All slots are presentation-only.

SHA-256:
- `game-cues.mp3`: `d82b7d703090f99f135930d9f81c3a6edfe2867c89cfa1cbd36caa4db0d75db8`
- `motor-drive.wav`: `9c56bbba847710da7e2403b32205afc62565f1ea336ec1bb9f49901c1d68cca3`
- `motor-idle.wav`: `22b9bebd0a2e82752e7238c94c9b23d5e6b0e6596736900bf44ed4c7973ac1d1`
